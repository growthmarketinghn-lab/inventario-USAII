-- USA II v5.0: one shared gallery per product code. Run after 001 and 002.
-- No storage objects or old per-unit records are deleted by this migration.
begin;

alter table public.products add column gallery_id uuid not null default gen_random_uuid() unique;

create table public.model_images (
 id uuid primary key default gen_random_uuid(),
 code text not null references public.products(code),
 path text not null unique,
 position integer not null,
 created_at timestamptz not null default now()
);
create index model_images_code on public.model_images(code,position);
alter table public.model_images enable row level security;
revoke all on public.model_images from anon,authenticated;
grant select on public.model_images to authenticated;

-- Copy references, NOT files. Prefer a single well-photographed current unit,
-- then fill missing slots from other units of the same model. Preserve all originals.
with ranked_units as (
 select i.id,i.code,i.present,i.last_seen,count(im.id) n
 from public.items i join public.images im on im.item_id=i.id
 join storage.objects obj on obj.bucket_id='inventory-images' and obj.name=im.path
 group by i.id,i.code,i.present,i.last_seen
), ranked_photos as (
 select im.code,im.path,im.created_at,
 row_number() over(partition by im.code order by im.n desc,im.present desc,im.last_seen desc,im.item_id,im.position,im.id) rn
 from (
 select u.code,u.n,u.present,u.last_seen,p.item_id,p.position,p.id,p.path,p.created_at
 from ranked_units u join public.images p on p.item_id=u.id
 join storage.objects obj on obj.bucket_id='inventory-images' and obj.name=p.path
 ) im
)
insert into public.model_images(code,path,position,created_at)
select code,path,rn::int,created_at from ranked_photos where rn<=5;

-- Model galleries are shared only among staff who can see a unit of that model.
-- Store staff can fill slots on models currently in their branch. Only admins can
-- reorder/remove images, as these changes affect every branch.
create function public.can_read_model(p_code text) returns boolean
language sql stable security definer set search_path='' as $$
 select public.is_admin() or exists(
  select 1 from public.items i join public.profiles p on p.id=auth.uid()
  where i.code=p_code and p.active and p.role='store' and i.store_code=p.store_code
 );
$$;
create function public.can_upload_model(p_code text) returns boolean
language sql stable security definer set search_path='' as $$
 select public.is_admin() or exists(
  select 1 from public.items i join public.profiles p on p.id=auth.uid()
  where i.code=p_code and i.present and p.active and p.role='store' and i.store_code=p.store_code
 );
$$;
create function public.model_path_code(p_path text) returns text
language sql stable security definer set search_path='' as $$
 select code from public.products
 where gallery_id=case when p_path ~ '^models/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
 then split_part(p_path,'/',2)::uuid else null end;
$$;
create policy model_images_read on public.model_images for select to authenticated
 using(public.can_read_model(code));

-- Freeze the old per-serial APIs and records; archive available only to admins.
revoke execute on function public.add_image(uuid,text),public.image_action(uuid,uuid,text) from authenticated,anon,public;
drop policy images_read on public.images;
create policy images_archive_read on public.images for select to authenticated using(public.is_admin());

drop policy inventory_object_read on storage.objects;
drop policy inventory_object_insert on storage.objects;
drop policy inventory_object_delete on storage.objects;
create policy inventory_object_read on storage.objects for select to authenticated using(
 bucket_id='inventory-images' and (
  public.is_admin()
  or public.can_read_model(public.model_path_code(name))
  or exists(select 1 from public.model_images m where m.path=name)
 )
);
create policy inventory_object_insert on storage.objects for insert to authenticated with check(
 bucket_id='inventory-images' and public.model_path_code(name) is not null
 and public.can_upload_model(public.model_path_code(name))
);
create policy inventory_object_delete on storage.objects for delete to authenticated using(
 bucket_id='inventory-images' and public.model_path_code(name) is not null
 and public.can_upload_model(public.model_path_code(name))
 and not exists(select 1 from public.model_images m where m.path=name)
);

create function public.add_model_image(p_code text,p_path text) returns uuid
language plpgsql security definer set search_path='' as $$
declare k uuid; n int;
begin
 if not public.can_upload_model(p_code) or public.model_path_code(p_path) is distinct from p_code then
  raise exception 'Sin acceso a esta galería';
 end if;
 perform 1 from public.products where code=p_code for update;
 if not found then raise exception 'Modelo no encontrado'; end if;
 if not exists(select 1 from storage.objects where bucket_id='inventory-images' and name=p_path) then
  raise exception 'Archivo no encontrado en Storage';
 end if;
 select count(*) into n from public.model_images where code=p_code;
 if n>=5 then raise exception 'El modelo ya tiene sus cinco fotografías'; end if;
 insert into public.model_images(code,path,position)
 values(p_code,p_path,coalesce((select max(position)+1 from public.model_images where code=p_code),1))
 returning id into k;
 insert into public.events(actor,kind,detail)
 values(auth.uid(),'foto_modelo_agregada',jsonb_build_object('codigo',p_code,'imagen',k));
 return k;
end $$;
create function public.model_image_action(p_code text,p_image uuid,p_action text) returns text
language plpgsql security definer set search_path='' as $$
declare im public.model_images; target public.model_images;
begin
 if not public.is_admin() then raise exception 'Solo un administrador puede modificar la galería compartida';end if;
 perform 1 from public.products where code=p_code for update;
 select * into im from public.model_images where id=p_image and code=p_code;
 if not found then raise exception 'Imagen no encontrada';end if;
 if p_action='delete' then delete from public.model_images where id=p_image;
 elsif p_action='cover' then update public.model_images set position=(select min(position)-1 from public.model_images where code=p_code) where id=p_image;
 elsif p_action='left' or p_action='right' then
  if p_action='left' then
   select * into target from public.model_images where code=p_code and position<im.position order by position desc limit 1;
  else
   select * into target from public.model_images where code=p_code and position>im.position order by position limit 1;
  end if;
  if target.id is not null then
   update public.model_images set position=case when id=p_image then target.position else im.position end where id in (p_image,target.id);
  end if;
 else raise exception 'Acción inválida';end if;
 insert into public.events(actor,kind,detail) values(auth.uid(),'foto_modelo_'||p_action,jsonb_build_object('codigo',p_code,'imagen',p_image));
 -- Only newly stored model files may be physically removed. Legacy photos are archived.
 if p_action='delete' and public.model_path_code(im.path)=p_code then return im.path; end if;
 return null;
end $$;
revoke execute on function public.can_read_model(text),public.can_upload_model(text),public.model_path_code(text),public.add_model_image(text,text),public.model_image_action(text,uuid,text) from public,anon;
grant execute on function public.can_read_model(text),public.can_upload_model(text),public.model_path_code(text),public.add_model_image(text,text),public.model_image_action(text,uuid,text) to authenticated;

-- Preserve existing view column names/order; append gallery metadata.
create or replace view public.inventory_list with (security_invoker=true) as
select i.*,p.name,p.category,p.brand,p.description,s.name store_name,
 (select count(*)::int from public.model_images im where im.code=i.code) photo_count,
 (select im.path from public.model_images im where im.code=i.code order by im.position,im.id limit 1) cover_path,
 (i.present and not i.conflict and i.review='available' and i.price_cents>0 and trim(p.name)<>'' and (select count(*) from public.model_images im where im.code=i.code)>=5) ready,
 (i.serial||' '||i.code||' '||p.name||' '||p.brand) search_text,
 case when not i.present then 'retired' when i.conflict then 'conflict' else i.review end display_status,
 p.gallery_id
from public.items i join public.products p on p.code=i.code join public.stores s on s.code=i.store_code;

create or replace view public.product_list with (security_invoker=true) as
select p.code,p.name,p.source_name,p.category,p.brand,p.description,p.name_edited,p.updated_at,
 (select count(*)::int from public.items i where i.code=p.code and i.present) units,
 (p.code||' '||p.name||' '||p.brand) search_text,
 p.gallery_id,
 (select count(*)::int from public.model_images im where im.code=p.code) photo_count,
 (select im.path from public.model_images im where im.code=p.code order by im.position,im.id limit 1) cover_path
from public.products p;

create or replace function public.dashboard_stats() returns jsonb language sql stable security invoker set search_path='' as $$
select jsonb_build_object(
 'total',count(*) filter(where present),'pending',count(*) filter(where present and review='pending'),
 'available',count(*) filter(where present and review='available'),'ready',count(*) filter(where ready),
 'photos',count(*) filter(where present and photo_count<5),'conflicts',count(*) filter(where present and conflict),
 'photo_models',count(distinct code) filter(where present),
 'photo_models_pending',count(distinct code) filter(where present and photo_count<5),
 'retired',count(*) filter(where not present),
 'stores',coalesce((select jsonb_agg(to_jsonb(x) order by x.code) from
  (select s.code,s.name,count(v.id) filter(where v.present) total,count(v.id) filter(where v.present and v.review='available') available,count(v.id) filter(where v.ready) ready
   from public.stores s left join public.inventory_list v on v.store_code=s.code where public.can_store(s.code) group by s.code,s.name)x),'[]'::jsonb)
) from public.inventory_list;
$$;

commit;
