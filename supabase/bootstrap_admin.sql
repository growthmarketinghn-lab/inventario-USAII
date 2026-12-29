-- Crea primero el usuario en Supabase Dashboard > Authentication > Users.
-- Reemplaza el correo por el del usuario creado; ejecutar como administrador SQL.
insert into public.profiles(id,email,full_name,role,store_code,active)
select id,email,'Administrador USA II','admin',null,true
from auth.users where lower(email)=lower('REEMPLAZAR_CORREO@ejemplo.com')
on conflict(id) do update set role='admin', store_code=null,active=true;
-- Comprueba que devolvió un registro:
select id,email,full_name,role,active from public.profiles where role='admin';
