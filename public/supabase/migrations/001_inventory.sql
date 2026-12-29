-- Ejecutar una vez, en un proyecto Supabase nuevo. Sin catálogo público.
begin;
create table public.stores (
  code text primary key check(code in ('01','02','04','05','06','07')),
  name text not null
);
insert into public.stores values ('01','Guamilito'),('02','El Benque'),('04','El Progreso'),('05','Terminal'),('06','Puerto Cortés'),('07','Calpules');
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null, full_name text not null check(length(full_name) between 1 and 120),
  role text not null check(role in ('admin','store')), store_code text references public.stores(code),
  active boolean not null default true, created_at timestamptz not null default now(),
  check((role='admin' and store_code is null) or (role='store' and store_code is not null))
);
create table public.products (
  code text primary key check(length(code) between 1 and 28),
  name text not null default '', source_name text not null default '', category text not null default 'Sin clasificar',
  brand text not null default '', description text not null default '', name_edited boolean not null default false,
  updated_at timestamptz not null default now()
);
create table public.items (
  id uuid primary key default gen_random_uuid(), company text not null check(length(company) between 1 and 2),
  code text not null references public.products(code), serial text not null check(length(serial) between 1 and 30), serial2 text not null default '',
  store_code text not null references public.stores(code), price_cents bigint check(price_cents>0 and price_cents<=9999999999),
  source_state text not null default '', source_exit text not null default '', source_annul text not null default '',
  present boolean not null default true, conflict boolean not null default false,
  review text not null default 'pending' check(review in ('pending','available','reserved','unavailable')),
  condition text not null default '', notes text not null default '',
  first_seen timestamptz not null default now(), last_seen timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(company,code,serial),
  check(not conflict or review<>'available'), check(present or review='pending')
);
create index items_store_present on public.items(store_code,present,review);
create index items_serial on public.items(serial);
create index items_code on public.items(code);
create table public.images (
  id uuid primary key default gen_random_uuid(), item_id uuid not null references public.items(id),
  path text not null unique, position integer not null, created_at timestamptz not null default now()
);
create index images_item on public.images(item_id,position);
create table public.imports (
  id uuid primary key default gen_random_uuid(), actor uuid references public.profiles(id),
  created_at timestamptz not null default now(), finished_at timestamptz, file_name text not null, master_name text,
  digest text not null check(digest ~ '^[a-f0-9]{64}$'), master_digest text,
  expected_series integer not null check(expected_series between 0 and 500000),
  expected_master integer not null check(expected_master between 0 and 200000),
  meta jsonb not null default '{}', status text not null default 'staging' check(status in ('staging','ready','completed','cancelled')),
  preview jsonb, report jsonb, base_import uuid references public.imports(id)
);
create table public.stage_series (
  import_id uuid not null references public.imports(id) on delete cascade, row_no integer not null check(row_no>0),
  company text not null, code text not null, serial text not null, serial2 text not null,
  store_code text not null, price_cents bigint, source_state text not null, source_exit text not null, source_annul text not null,
  primary key(import_id,row_no)
);
create table public.stage_master (
  import_id uuid not null references public.imports(id) on delete cascade, row_no integer not null check(row_no>0),
  code text not null,name text not null, primary key(import_id,row_no)
);
create table public.issues (
  id bigint generated always as identity primary key, import_id uuid not null references public.imports(id),
  code text not null default '', serial text not null default '', store_code text not null default '',
  kind text not null, detail text not null, created_at timestamptz not null default now()
);
create index issues_import on public.issues(import_id);
create table public.events (
  id bigint generated always as identity primary key, item_id uuid references public.items(id),
  actor uuid references public.profiles(id), kind text not null, detail jsonb not null default '{}', created_at timestamptz not null default now()
);
create index events_item on public.events(item_id,created_at desc);

-- Security helpers are deliberately owner-executed, with fixed search_path.
create function public.active_member() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.profiles p where p.id=auth.uid() and p.active);
$$;
create function public.is_admin() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.profiles p where p.id=auth.uid() and p.active and p.role='admin');
$$;
create function public.can_store(p_code text) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.profiles p where p.id=auth.uid() and p.active and (p.role='admin' or p.store_code=p_code));
$$;
create function public.can_item(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.items i join public.profiles p on p.id=auth.uid() and p.active and (p.role='admin' or p.store_code=i.store_code) where i.id=p_id);
$$;
create function public.folder_item(p_path text) returns uuid language sql immutable set search_path='' as $$
  select case when split_part(p_path,'/',1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then split_part(p_path,'/',1)::uuid else null end;
$$;
alter table public.stores enable row level security;
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.items enable row level security;
alter table public.images enable row level security;
alter table public.imports enable row level security;
alter table public.stage_series enable row level security;
alter table public.stage_master enable row level security;
alter table public.issues enable row level security;
alter table public.events enable row level security;
create policy stores_read on public.stores for select to authenticated using(public.active_member());
create policy profiles_read on public.profiles for select to authenticated using(id=auth.uid() or public.is_admin());
create policy products_read on public.products for select to authenticated using(public.active_member());
create policy items_read on public.items for select to authenticated using(public.can_store(store_code));
create policy images_read on public.images for select to authenticated using(public.can_item(item_id));
create policy imports_read on public.imports for select to authenticated using(public.is_admin());
create policy issues_read on public.issues for select to authenticated using(public.is_admin());
create policy events_read on public.events for select to authenticated using(public.is_admin() or (item_id is not null and public.can_item(item_id)));
revoke all on public.stores,public.profiles,public.products,public.items,public.images,public.imports,public.stage_series,public.stage_master,public.issues,public.events from anon,authenticated;
grant select on public.stores,public.profiles,public.products,public.items,public.images,public.imports,public.issues,public.events to authenticated;
-- El servidor de gestión de cuentas utiliza exclusivamente la clave service_role.
grant select,insert,update on public.profiles to service_role;
grant insert on public.events to service_role;
grant usage, select on sequence public.events_id_seq to service_role;
-- Private images. Files follow <item UUID>/<random UUID>.jpg; only permitted branch can access.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('inventory-images','inventory-images',false,5500000,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
create policy inventory_object_read on storage.objects for select to authenticated using(bucket_id='inventory-images' and public.can_item(public.folder_item(name)));
create policy inventory_object_insert on storage.objects for insert to authenticated with check(
 bucket_id='inventory-images' and public.can_item(public.folder_item(name)) and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$'
);
create policy inventory_object_delete on storage.objects for delete to authenticated using(
 bucket_id='inventory-images' and public.can_item(public.folder_item(name)) and not exists(select 1 from public.images im where im.path=name)
);

create view public.inventory_list with (security_invoker=true) as
select i.*,p.name,p.category,p.brand,p.description,s.name store_name,
  (select count(*)::int from public.images im where im.item_id=i.id) photo_count,
  (select im.path from public.images im where im.item_id=i.id order by im.position,im.id limit 1) cover_path,
  (i.present and not i.conflict and i.review='available' and i.price_cents>0 and trim(p.name)<>'' and (select count(*) from public.images im where im.item_id=i.id)>=5) ready,
  (i.serial||' '||i.code||' '||p.name||' '||p.brand) search_text
from public.items i join public.products p on p.code=i.code join public.stores s on s.code=i.store_code;
revoke all on public.inventory_list from anon,authenticated;
grant select on public.inventory_list to authenticated;
create view public.product_list with (security_invoker=true) as
select p.*,(select count(*)::int from public.items i where i.code=p.code and i.present) units,(p.code||' '||p.name||' '||p.brand) search_text from public.products p;
revoke all on public.product_list from anon,authenticated;
grant select on public.product_list to authenticated;

create function public.dashboard_stats() returns jsonb language sql stable security invoker set search_path='' as $$
select jsonb_build_object(
 'total',count(*) filter(where present),'pending',count(*) filter(where present and review='pending'),
 'available',count(*) filter(where present and review='available'),'ready',count(*) filter(where ready),
 'photos',count(*) filter(where present and photo_count<5),'conflicts',count(*) filter(where present and conflict),
 'retired',count(*) filter(where not present),
 'stores',coalesce((select jsonb_agg(to_jsonb(x) order by x.code) from
  (select s.code,s.name,count(v.id) filter(where v.present) total,count(v.id) filter(where v.present and v.review='available') available,count(v.id) filter(where v.ready) ready
   from public.stores s left join public.inventory_list v on v.store_code=s.code where public.can_store(s.code) group by s.code,s.name)x),'[]'::jsonb)
) from public.inventory_list;
$$;
create function public.edit_item(p_id uuid,p_review text,p_condition text,p_notes text) returns void language plpgsql security definer set search_path='' as $$
declare old public.items;
begin
 if not public.can_item(p_id) then raise exception 'Sin acceso al artículo'; end if;
 select * into old from public.items where id=p_id for update;
 if p_review not in ('pending','available','reserved','unavailable') or (not old.present and p_review<>'pending') or (old.conflict and p_review='available') then raise exception 'Estado comercial no permitido para esta unidad';end if;
 if length(coalesce(p_condition,''))>180 or length(coalesce(p_notes,''))>4000 then raise exception 'Texto demasiado extenso';end if;
 update public.items set review=p_review,condition=coalesce(p_condition,''),notes=coalesce(p_notes,''),updated_at=now() where id=p_id;
 insert into public.events(item_id,actor,kind,detail) values(p_id,auth.uid(),'edicion',jsonb_build_object('estado_anterior',old.review,'estado_actual',p_review,'condicion',p_condition));
end $$;
create function public.edit_product(p_code text,p_name text,p_category text,p_brand text,p_description text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'Acceso administrativo requerido';end if;
 if length(trim(coalesce(p_name,''))) not between 1 and 254 or length(coalesce(p_brand,''))>80 or length(coalesce(p_category,''))>80 or length(coalesce(p_description,''))>4000 then raise exception 'Datos de modelo inválidos';end if;
 update public.products set name=trim(p_name),name_edited=true,category=coalesce(p_category,''),brand=coalesce(p_brand,''),description=coalesce(p_description,''),updated_at=now() where code=p_code;
 if not found then raise exception 'Modelo no encontrado';end if;
 insert into public.events(actor,kind,detail) values(auth.uid(),'modelo',jsonb_build_object('codigo',p_code,'nombre',p_name));
end $$;
create function public.add_image(p_id uuid,p_path text) returns uuid language plpgsql security definer set search_path='' as $$
declare n int; k uuid;
begin
 if not public.can_item(p_id) or public.folder_item(p_path) is distinct from p_id then raise exception 'Sin acceso a esta imagen';end if;
 perform 1 from public.items where id=p_id for update;
 if not exists(select 1 from storage.objects where bucket_id='inventory-images' and name=p_path) then raise exception 'Archivo no encontrado en Storage'; end if;
 select count(*) into n from public.images where item_id=p_id;
 if n>=30 then raise exception 'Máximo 30 fotos por unidad';end if;
 insert into public.images(item_id,path,position) values(p_id,p_path,coalesce((select max(position)+1 from public.images where item_id=p_id),1)) returning id into k;
 insert into public.events(item_id,actor,kind,detail) values(p_id,auth.uid(),'foto_agregada',jsonb_build_object('imagen',k));
 return k;
end $$;
create function public.image_action(p_id uuid,p_image uuid,p_action text) returns text language plpgsql security definer set search_path='' as $$
declare im public.images; target public.images;
begin
 if not public.can_item(p_id) then raise exception 'Sin acceso';end if;
 perform 1 from public.items where id=p_id for update;
 select * into im from public.images where id=p_image and item_id=p_id;if not found then raise exception 'Imagen no encontrada';end if;
 if p_action='delete' then delete from public.images where id=p_image;
 elsif p_action='cover' then update public.images set position=(select min(position)-1 from public.images where item_id=p_id) where id=p_image;
 elsif p_action='left' or p_action='right' then
  if p_action='left' then select * into target from public.images where item_id=p_id and position<im.position order by position desc limit 1;
  else select * into target from public.images where item_id=p_id and position>im.position order by position limit 1;end if;
  if target.id is not null then update public.images set position=case when id=p_image then target.position else im.position end where id in (p_image,target.id);end if;
 else raise exception 'Acción inválida';end if;
 insert into public.events(item_id,actor,kind,detail) values(p_id,auth.uid(),'foto_'||p_action,jsonb_build_object('imagen',p_image));
 return im.path;
end $$;

-- Importación en dos fases: staging en lotes, previsualización y transacción atómica.
create function public.begin_import(p_file_name text,p_master_name text,p_digest text,p_master_digest text,p_expected_series integer,p_expected_master integer,p_meta jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare k uuid;prev uuid;
begin
 if not public.is_admin() then raise exception 'Acceso administrativo requerido';end if;
 if p_expected_series<1 then raise exception 'No hay candidatos; compruebe el archivo.';end if;
 if p_expected_master>0 and (p_master_digest is null or p_master_name is null) then raise exception 'Catálogo maestro incompleto';end if;
 select id into prev from public.imports where status='completed' order by finished_at desc limit 1;
 if p_meta->>'fecha_dbf' ~ '^\d{4}-\d{2}-\d{2}$' and exists(select 1 from public.imports i where i.id=prev and i.meta->>'fecha_dbf' ~ '^\d{4}-\d{2}-\d{2}$' and i.meta->>'fecha_dbf'>p_meta->>'fecha_dbf') then raise exception 'El encabezado DBF es anterior al último aplicado; verifica la copia';end if;
 insert into public.imports(actor,file_name,master_name,digest,master_digest,expected_series,expected_master,meta,base_import)
 values(auth.uid(),left(p_file_name,150),left(p_master_name,150),p_digest,p_master_digest,p_expected_series,p_expected_master,coalesce(p_meta,'{}'),prev) returning id into k;
 return k;
end $$;
create function public.stage_batch(p_import uuid,p_kind text,p_rows jsonb) returns integer language plpgsql security definer set search_path='' as $$
declare job public.imports;n integer;
begin
 if not public.is_admin() then raise exception 'Acceso administrativo requerido';end if;
 select * into job from public.imports where id=p_import for update;
 if not found or job.actor is distinct from auth.uid() or job.status<>'staging' then raise exception 'Importación no disponible';end if;
 if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows) not between 1 and 500 then raise exception 'Lote inválido (1 a 500)';end if;
 if p_kind='series' then
  insert into public.stage_series(import_id,row_no,company,code,serial,serial2,store_code,price_cents,source_state,source_exit,source_annul)
  select p_import,r.row_no,upper(trim(r.company)),upper(trim(r.code)),upper(trim(r.serial)),trim(r.serial2),r.store_code,r.price_cents,trim(r.source_state),trim(r.source_exit),trim(r.source_annul)
  from jsonb_to_recordset(p_rows) as r(row_no int,company text,code text,serial text,serial2 text,store_code text,price_cents bigint,source_state text,source_exit text,source_annul text)
  on conflict(import_id,row_no) do nothing;
  select count(*) into n from public.stage_series where import_id=p_import;
  if n>job.expected_series then raise exception 'Lote excede el total anunciado';end if;
 elsif p_kind='master' then
  insert into public.stage_master(import_id,row_no,code,name)
  select p_import,r.row_no,upper(trim(r.code)),trim(r.name) from jsonb_to_recordset(p_rows) as r(row_no int,code text,name text)
  on conflict(import_id,row_no) do nothing;
  select count(*) into n from public.stage_master where import_id=p_import;
  if n>job.expected_master then raise exception 'Lote excede el total anunciado';end if;
 else raise exception 'Tipo de lote inválido';end if;
 return n;
end $$;
create function public.preview_import(p_import uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare job public.imports; v_report jsonb; n int; m int;
begin
 if not public.is_admin() then raise exception 'Acceso administrativo requerido';end if;
 select * into job from public.imports where id=p_import for update;
 if not found or job.actor is distinct from auth.uid() or job.status not in ('staging','ready') then raise exception 'Importación no disponible';end if;
 select count(*) into n from public.stage_series where import_id=p_import;
 select count(*) into m from public.stage_master where import_id=p_import;
 if n<>job.expected_series or m<>job.expected_master then raise exception 'Faltan lotes; no se puede confirmar';end if;
 if exists(select 1 from public.stage_series where import_id=p_import and (store_code not in ('01','02','04','05','06','07') or source_exit<>'' or upper(source_annul) in ('T','Y','1') or length(company)>2 or length(code)>28 or length(serial)>30 or length(serial2)>30 or length(source_state)>10 or length(source_annul)>10 or (price_cents is not null and (price_cents<=0 or price_cents>9999999999)))) then raise exception 'Hay registros incompatibles con las reglas de importación';end if;
 if exists(select 1 from public.stage_master where import_id=p_import and (length(code) not between 1 and 28 or length(name)>254)) or exists(select 1 from public.stage_master where import_id=p_import group by code having count(*)>1) then raise exception 'Catálogo maestro inválido o con códigos duplicados';end if;
 with valid as (select distinct on(company,code,serial) company,code,serial,store_code,price_cents,source_state,(count(*) over(partition by serial)>1) conflict from public.stage_series where import_id=p_import and company<>'' and code<>'' and serial<>'' order by company,code,serial,row_no),
 stats as(select count(*)::int units,count(*) filter(where i.id is null)::int new_count,
 count(*) filter(where i.id is not null and i.price_cents is distinct from v.price_cents)::int prices,
 count(*) filter(where i.id is not null and i.store_code<>v.store_code)::int transfers,
 count(*) filter(where i.id is not null and i.source_state<>v.source_state)::int states,
 count(*) filter(where v.conflict)::int conflicts from valid v left join public.items i using(company,code,serial)),
 removed as(select count(*)::int removed_count from public.items i where i.present and not exists(select 1 from valid v where (v.company,v.code,v.serial)=(i.company,i.code,i.serial)))
 select jsonb_build_object('candidatos',n,'unidades',stats.units,'nuevos',stats.new_count,'precios_modificados',stats.prices,'traslados',stats.transfers,'cambios_estado',stats.states,'series_conflicto',stats.conflicts,'retirados',removed.removed_count,'anteriores',(select count(*) from public.items where present),'modelos',m,'invalidos',(select count(*) from public.stage_series where import_id=p_import and (company='' or code='' or serial=''))) into v_report from stats,removed;
 if (v_report->>'unidades')::int=0 then raise exception 'No se identificaron unidades válidas';end if;
 update public.imports set status='ready',preview=v_report where id=p_import;
 return v_report;
end $$;
create function public.finalize_import(p_import uuid,p_confirm_mass boolean default false) returns jsonb language plpgsql security definer set search_path='' as $$
declare job public.imports;last_id uuid;v_report jsonb;v_preview jsonb;nnew int;nupdated int;nretired int;nissues int;
begin
 if not public.is_admin() then raise exception 'Acceso administrativo requerido';end if;
 perform pg_advisory_xact_lock(728208);
 select * into job from public.imports where id=p_import for update;
 if not found or job.actor is distinct from auth.uid() or job.status<>'ready' then raise exception 'Importación no preparada';end if;
 select id into last_id from public.imports where status='completed' order by finished_at desc limit 1;
 if last_id is distinct from job.base_import then raise exception 'Otra carga fue aplicada; inicia una importación nueva';end if;
 v_preview:=public.preview_import(p_import);
 if (v_preview->>'anteriores')::numeric>0 and (v_preview->>'retirados')::numeric>(v_preview->>'anteriores')::numeric*0.30 and not p_confirm_mass then raise exception 'La retirada supera el 30%%; confirma explícitamente';end if;
 -- Crear/actualizar nombres maestros, respetando nombres editados a mano.
 insert into public.products(code,name,source_name,category)
 select code,name,name,case
 when upper(name) like '%LAVAD%' then 'Lavadoras'
 when upper(name) like '%SECAD%' then 'Secadoras'
 when upper(name) like '%REFRIG%' then 'Refrigeradoras'
 when upper(name) like '%CONGEL%' then 'Congeladores'
 when upper(name) like '%MICROOND%' then 'Microondas'
 when upper(name) like '%ESTUFA%' or upper(name) like '%COCINA%' then 'Estufas'
 when upper(name) like '%AIRE ACOND%' then 'Aires acondicionados'
 when upper(name) like '%TELEV%' then 'Televisores'
 else 'Sin clasificar' end from public.stage_master where import_id=p_import
 on conflict(code) do update set source_name=excluded.source_name,name=case when public.products.name_edited then public.products.name else excluded.name end,category=case when public.products.name_edited or public.products.category<>'Sin clasificar' then public.products.category else excluded.category end,updated_at=now();
 insert into public.products(code) select distinct code from public.stage_series where import_id=p_import and company<>'' and code<>'' and serial<>'' on conflict do nothing;
 -- Una unidad por clave de origen. Toda serial repetida se bloquea.
 create temporary table import_units on commit drop as
 select distinct on(company,code,serial) company,code,serial,serial2,store_code,price_cents,source_state,source_exit,source_annul,
 (count(*) over(partition by serial)>1) conflict
 from public.stage_series where import_id=p_import and company<>'' and code<>'' and serial<>'' order by company,code,serial,row_no;
 insert into public.issues(import_id,code,serial,store_code,kind,detail)
 select p_import,code,serial,store_code,'identificacion','Falta empresa, código o serie' from public.stage_series where import_id=p_import and (company='' or code='' or serial='');
 insert into public.issues(import_id,code,serial,store_code,kind,detail)
 select p_import,code,serial,store_code,'serie_duplicada','Serie repetida entre candidatos; corregir en FoxPro' from pg_temp.import_units where conflict;
 insert into public.issues(import_id,code,serial,store_code,kind,detail)
 select p_import,u.code,u.serial,u.store_code,'modelo_desconocido','Código sin nombre en maestro' from pg_temp.import_units u join public.products p on p.code=u.code where trim(p.name)='';
 insert into public.issues(import_id,code,serial,store_code,kind,detail)
 select p_import,code,serial,store_code,'precio_invalido','Precio ausente o no positivo' from pg_temp.import_units where price_cents is null;
 select count(*) into nnew from pg_temp.import_units u where not exists(select 1 from public.items i where (i.company,i.code,i.serial)=(u.company,u.code,u.serial));
 -- Registrar cambios antes de escribirlos. Los datos manuales y fotos nunca se borran.
 insert into public.events(item_id,actor,kind,detail)
 select i.id,auth.uid(),'sincronizacion',jsonb_build_object('precio_anterior',i.price_cents,'precio_actual',u.price_cents,'sucursal_anterior',i.store_code,'sucursal_actual',u.store_code,'presente_antes',i.present,'estado_anterior',i.source_state,'estado_actual',u.source_state)
 from public.items i join pg_temp.import_units u using(company,code,serial)
 where (i.store_code,i.price_cents,i.serial2,i.source_state,i.source_exit,i.source_annul,i.conflict,i.present) is distinct from (u.store_code,u.price_cents,u.serial2,u.source_state,u.source_exit,u.source_annul,u.conflict,true);
 get diagnostics nupdated=row_count;
 insert into public.items(company,code,serial,serial2,store_code,price_cents,source_state,source_exit,source_annul,conflict)
 select company,code,serial,serial2,store_code,price_cents,source_state,source_exit,source_annul,conflict from pg_temp.import_units
 on conflict(company,code,serial) do update set
 review=case when not public.items.present or public.items.source_state<>excluded.source_state or excluded.conflict then 'pending' else public.items.review end,
 store_code=excluded.store_code,price_cents=excluded.price_cents,serial2=excluded.serial2,source_state=excluded.source_state,source_exit=excluded.source_exit,source_annul=excluded.source_annul,conflict=excluded.conflict,present=true,last_seen=now(),
 updated_at=case when (public.items.store_code,public.items.price_cents,public.items.serial2,public.items.source_state,public.items.conflict,public.items.present) is distinct from (excluded.store_code,excluded.price_cents,excluded.serial2,excluded.source_state,excluded.conflict,true) then now() else public.items.updated_at end;
 insert into public.events(item_id,actor,kind,detail)
 select i.id,auth.uid(),'ingreso',jsonb_build_object('codigo',i.code,'serie',i.serial,'sucursal',i.store_code,'precio_centavos',i.price_cents) from public.items i join pg_temp.import_units u using(company,code,serial) where i.first_seen=now();
 insert into public.events(item_id,actor,kind,detail)
 select i.id,auth.uid(),'retirado',jsonb_build_object('motivo','No figura como candidato en el archivo completo') from public.items i where i.present and not exists(select 1 from pg_temp.import_units u where (i.company,i.code,i.serial)=(u.company,u.code,u.serial));
 get diagnostics nretired=row_count;
 update public.items i set present=false,review='pending',updated_at=now() where i.present and not exists(select 1 from pg_temp.import_units u where (i.company,i.code,i.serial)=(u.company,u.code,u.serial));
 select count(*) into nissues from public.issues where import_id=p_import;
 v_report:=job.meta||v_preview||jsonb_build_object('nuevos',nnew,'actualizados',nupdated,'retirados',nretired,'sin_cambios',(v_preview->>'unidades')::int-nnew-nupdated,'incidencias',nissues);
 update public.imports set status='completed',finished_at=now(),report=v_report where id=p_import;
 delete from public.stage_series where import_id=p_import;delete from public.stage_master where import_id=p_import;
 return v_report;
end $$;
create function public.cancel_import(p_import uuid) returns void language plpgsql security definer set search_path='' as $$
declare job public.imports;
begin
 if not public.is_admin() then raise exception 'Acceso administrativo requerido';end if;
 select * into job from public.imports where id=p_import for update;
 if not found or job.status not in ('staging','ready') then raise exception 'Carga no cancelable';end if;
 update public.imports set status='cancelled',finished_at=now() where id=p_import;
 delete from public.stage_series where import_id=p_import;delete from public.stage_master where import_id=p_import;
end $$;
-- Explicit RPC grants, no implicit anonymous execution.
revoke execute on function public.active_member(),public.is_admin(),public.can_store(text),public.can_item(uuid),public.folder_item(text),public.dashboard_stats(),public.edit_item(uuid,text,text,text),public.edit_product(text,text,text,text,text),public.add_image(uuid,text),public.image_action(uuid,uuid,text),public.begin_import(text,text,text,text,integer,integer,jsonb),public.stage_batch(uuid,text,jsonb),public.preview_import(uuid),public.finalize_import(uuid,boolean),public.cancel_import(uuid) from public,anon;
grant execute on function public.active_member(),public.is_admin(),public.can_store(text),public.can_item(uuid),public.folder_item(text),public.dashboard_stats(),public.edit_item(uuid,text,text,text),public.edit_product(text,text,text,text,text),public.add_image(uuid,text),public.image_action(uuid,uuid,text),public.begin_import(text,text,text,text,integer,integer,jsonb),public.stage_batch(uuid,text,jsonb),public.preview_import(uuid),public.finalize_import(uuid,boolean),public.cancel_import(uuid) to authenticated;
commit;
