-- Actualización V4 para una base V2/V3. Ejecutar una vez; no elimina datos.
begin;
set local statement_timeout='0';
create table public.brands (
 id uuid primary key default gen_random_uuid(),
 name text not null unique check(length(trim(name)) between 1 and 80),
 aliases text[] not null default '{}',
 active boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create unique index brands_name_lower on public.brands(lower(name));
alter table public.brands enable row level security;
create policy brands_read on public.brands for select to authenticated using(public.active_member());
revoke all on public.brands from anon,authenticated;
grant select on public.brands to authenticated;
alter table public.products add column brand_manual boolean not null default false;
-- Conservar marcas existentes, incluyendo sus variantes de mayúsculas.
insert into public.brands(name) select min(trim(brand)) from public.products where trim(brand)<>'' group by lower(trim(brand));
update public.products p set brand=b.name,brand_manual=true from public.brands b where lower(trim(p.brand))=lower(b.name);
insert into public.brands(name,aliases) values
('Whirlpool',array['WHIRLPOOL','WHILPOOL','WHIRPOOL','WHILPOOR']),
('Frigidaire',array['FRIGIDAIRE','FRIGIDARE']),
('General Electric',array['G.E.','GE','GENERAL ELECTRIC']),
('Kenmore',array['KENMORE']),
('LG',array['LG','LG.']),
('Samsung',array['SAMSUNG']),
('Maytag',array['MAYTAG']),
('Amana',array['AMANA']),
('KitchenAid',array['KITCHENAID','KITCHEN AID']),
('Haier',array['HAIER']),
('Midea',array['MIDEA']),
('Avanti',array['AVANTI']),
('Danby',array['DANBY']),
('Daewoo',array['DAEWOO']),
('Oster',array['OSTER']),
('Hamilton Beach',array['HAMILTON BEACH','H.B.','H.B','H&B']),
('Sunbeam',array['SUNBEAM','SUMBEAM']),
('Panasonic',array['PANASONIC']),
('Sony',array['SONY']),
('Sharp',array['SHARP']),
('RCA',array['RCA']),
('Toshiba',array['TOSHIBA']),
('Philips',array['PHILIPS']),
('Cuisinart',array['CUISINART']),
('DeLonghi',array['DELONGHI','DE LONGHI']),
('Benecasa',array['BENECASA','BENE CASA']),
('Uniware',array['UNIWARE']),
('Oasis',array['OASIS']),
('Magic Chef',array['MAGIC CHEF']),
('Black+Decker',array['BLACK DECKER','BLACK & DECKER','B&D','BLACK+DECKER']),
('Breville',array['BREVILLE']),
('Brentwood',array['BRENTWOOD']),
('Fedders',array['FEDDERS']),
('Admiral',array['ADMIRAL']),
('Fisher & Paykel',array['FISHER PAYKEL','FISHER & PAYKEL']),
('Hisense',array['HISENSE']),
('Sanyo',array['SANYO']),
('Magnavox',array['MAGNAVOX']),
('Emerson',array['EMERSON']),
('Sylvania',array['SYLVANIA']),
('Vizio',array['VIZIO']),
('TCL',array['TCL']),
('Insignia',array['INSIGNIA']),
('Hitachi',array['HITACHI']),
('Electrolux',array['ELECTROLUX']),
('Bosch',array['BOSCH']),
('Westinghouse',array['WESTINGHOUSE']),
('Hotpoint',array['HOTPOINT']),
('Jenn-Air',array['JENN AIR','JENNAIR']),
('Thermador',array['THERMADOR']),
('Lasko',array['LASKO']),
('Bionaire',array['BIONAIRE']),
('Honeywell',array['HONEYWELL']),
('Keystone',array['KEYSTONE']),
('Arctic King',array['ARCTIC KING']),
('Arctic Wind',array['ARCTIC WIND']),
('Garrison',array['GARRISON']),
('Freo',array['FREO']),
('Cool Living',array['COOL LIVING']),
('Hampton Bay',array['HAMPTON BAY']),
('Wintair',array['WINTAIR']),
('Everstar',array['EVERSTAR']),
('Kool King',array['KOOL KING']),
('Perfect Aire',array['PERFECT AIRE']),
('Goldstar',array['GOLDSTAR']),
('Omnicool',array['OMNICOOL']),
('Ninja',array['NINJA']),
('Mr. Coffee',array['MR COFFEE']),
('Proctor Silex',array['PROCTOR SILEX','P.S.']),
('Crock-Pot',array['CROCK POT','CROCKPOT']),
('Presto',array['PRESTO']),
('Farberware',array['FARBERWARE']),
('Toastmaster',array['TOASTMASTER']),
('George Foreman',array['GEORGE FOREMAN']),
('Nesco',array['NESCO']),
('Bissell',array['BISSELL']),
('Hoover',array['HOOVER']),
('Dirt Devil',array['DIRT DEVIL']),
('Shark',array['SHARK']),
('Dyson',array['DYSON']),
('Remington',array['REMINGTON']),
('Conair',array['CONAIR']),
('Revlon',array['REVLON']),
('Brother',array['BROTHER']),
('Epson',array['EPSON']),
('Canon',array['CANON']),
('Sceptre',array['SCEPTRE']),
('Onn',array['ONN']),
('Tramontina',array['TRAMONTINA']),
('Imusa',array['IMUSA']),
('NutriBullet',array['NUTRIBULLET']),
('Euro-Pro',array['EURO PRO']),
('Coleman',array['COLEMAN']),
('Igloo',array['IGLOO']),
('Tappan',array['TAPPAN']),
('Roper',array['ROPER']),
('Estate',array['ESTATE']),
('Speed Queen',array['SPEED QUEEN']),
('Kenwood',array['KENWOOD'])
on conflict(lower(name)) do update set aliases=excluded.aliases;
create function public.brand_normalize(p text) returns text language sql immutable set search_path='' as $$
 select trim(regexp_replace(upper(coalesce(p,'')),'[^A-Z0-9]+',' ','g'));
$$;
create function public.detect_brand(p_name text) returns text language sql stable security definer set search_path='' as $$
 with match as (
  select distinct b.name from public.brands b cross join lateral unnest(array[b.name]||b.aliases) a
  where b.active and public.brand_normalize(a)<>'' and strpos(' '||public.brand_normalize(p_name)||' ',' '||public.brand_normalize(a)||' ')>0
 )
 select case when count(*)=1 then min(name) else '' end from match;
$$;
create function public.auto_brand() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not new.brand_manual and trim(new.brand)='' then
  if tg_op='INSERT' then new.brand:=public.detect_brand(coalesce(nullif(new.source_name,''),new.name));
  elsif (new.source_name,new.name) is distinct from (old.source_name,old.name) then new.brand:=public.detect_brand(coalesce(nullif(new.source_name,''),new.name)); end if;
 end if;
 return new;
end $$;
create trigger products_auto_brand before insert or update of source_name,name,brand,brand_manual on public.products for each row execute function public.auto_brand();
-- Backfill only blanks, never overwrite a human assignment.
with detected as materialized (
 select code,public.detect_brand(coalesce(nullif(source_name,''),name)) brand from public.products
 where brand='' and not brand_manual and (source_name<>'' or name<>'')
)
update public.products p set brand=d.brand from detected d where p.code=d.code and d.brand<>'';
-- Append a column to existing view; all original column names/positions stay unchanged.
create or replace view public.inventory_list with (security_invoker=true) as
select i.*,p.name,p.category,p.brand,p.description,s.name store_name,
 (select count(*)::int from public.images im where im.item_id=i.id) photo_count,
 (select im.path from public.images im where im.item_id=i.id order by im.position,im.id limit 1) cover_path,
 (i.present and not i.conflict and i.review='available' and i.price_cents>0 and trim(p.name)<>'' and (select count(*) from public.images im where im.item_id=i.id)>=5) ready,
 (i.serial||' '||i.code||' '||p.name||' '||p.brand) search_text,
 case when not i.present then 'retired' when i.conflict then 'conflict' else i.review end display_status
 from public.items i join public.products p on p.code=i.code join public.stores s on s.code=i.store_code;
create view public.brand_list with (security_invoker=true) as
 select b.*,coalesce(p.models,0)::int models,coalesce(i.units,0)::int units
 from public.brands b
 left join (select brand,count(*) models from public.products group by brand) p on p.brand=b.name
 left join (select p.brand,count(*) units from public.items i join public.products p on p.code=i.code where i.present group by p.brand) i on i.brand=b.name;
revoke all on public.brand_list from anon,authenticated;
grant select on public.brand_list to authenticated;
create function public.catalog_options() returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('brands',coalesce((select jsonb_agg(jsonb_build_object('name',name,'active',active) order by name) from public.brands),'[]'::jsonb),
 'categories',coalesce((select jsonb_agg(category order by category) from (select distinct category from public.products where category<>'') s),'[]'::jsonb));
$$;
create or replace function public.edit_product(p_code text,p_name text,p_category text,p_brand text,p_description text) returns void language plpgsql security definer set search_path='' as $$
declare b text; old_brand text;
begin
 if not public.is_admin() then raise exception 'Acceso administrativo requerido';end if;
 if length(trim(coalesce(p_name,''))) not between 1 and 254 or length(coalesce(p_brand,''))>80 or length(coalesce(p_category,''))>80 or length(coalesce(p_description,''))>4000 then raise exception 'Datos de modelo inválidos';end if;
 perform pg_advisory_xact_lock(728208);
 select brand into old_brand from public.products where code=p_code;
 if not found then raise exception 'Modelo no encontrado';end if;
 if trim(coalesce(p_brand,''))<>'' then
  select name into b from public.brands where lower(name)=lower(trim(p_brand)) and (active or name=old_brand);
  if not found then raise exception 'Selecciona una marca activa del catálogo';end if;
 else b:=''; end if;
 update public.products set name=trim(p_name),name_edited=true,category=coalesce(p_category,''),brand=b,brand_manual=true,description=coalesce(p_description,''),updated_at=now() where code=p_code;
 insert into public.events(actor,kind,detail) values(auth.uid(),'modelo',jsonb_build_object('codigo',p_code,'nombre',p_name,'marca',b));
end $$;
create function public.save_brand(p_id uuid,p_name text,p_aliases text[],p_active boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare bid uuid; previous text; clean text; a text[];
begin
 if not public.is_admin() then raise exception 'Acceso administrativo requerido';end if;
 clean:=trim(coalesce(p_name,''));
 if length(clean) not between 1 and 80 or p_active is null or cardinality(coalesce(p_aliases,array[]::text[]))>40 or exists(select 1 from unnest(coalesce(p_aliases,array[]::text[])) s where length(s)>80) then raise exception 'Datos de marca inválidos';end if;
 select coalesce(array_agg(distinct trim(s)),array[]::text[]) into a from unnest(coalesce(p_aliases,array[]::text[])) s where trim(s)<>'';
 perform pg_advisory_xact_lock(728208);
 if p_id is null then insert into public.brands(name,aliases,active) values(clean,a,p_active) returning id into bid;
 else
  select name into previous from public.brands where id=p_id for update;
  if not found then raise exception 'Marca no encontrada';end if;
  update public.brands set name=clean,aliases=a,active=p_active,updated_at=now() where id=p_id returning id into bid;
  if previous<>clean then update public.products set brand=clean,updated_at=now() where brand=previous;end if;
 end if;
 insert into public.events(actor,kind,detail) values(auth.uid(),'marca',jsonb_build_object('marca',clean,'activa',p_active,'anterior',previous));
 return bid;
end $$;
create function public.detect_missing_brands() returns integer language plpgsql security definer set search_path='' as $$
declare n int;
begin
 if not public.is_admin() then raise exception 'Acceso administrativo requerido';end if;
 perform pg_advisory_xact_lock(728208);
 with detected as materialized(select code,public.detect_brand(coalesce(nullif(source_name,''),name)) brand from public.products where brand='' and not brand_manual)
 update public.products p set brand=d.brand,updated_at=now() from detected d where p.code=d.code and d.brand<>'';
 get diagnostics n=row_count;
 insert into public.events(actor,kind,detail) values(auth.uid(),'deteccion_marcas',jsonb_build_object('modelos_actualizados',n));
 return n;
end $$;
revoke execute on function public.brand_normalize(text),public.detect_brand(text),public.auto_brand(),public.catalog_options(),public.save_brand(uuid,text,text[],boolean),public.detect_missing_brands() from public,anon;
grant execute on function public.catalog_options(),public.save_brand(uuid,text,text[],boolean),public.detect_missing_brands() to authenticated;
commit;
