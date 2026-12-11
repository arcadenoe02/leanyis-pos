-- Datos base y permisos de la API para instalaciones nuevas.
\o /dev/null
create or replace function pg_temp.ok(c boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(c,false) then raise exception 'FALLA: %', msg; end if; raise notice 'ok  %', msg; end $$;
reset role;
select pg_temp.ok((select count(*) from planes) = 3, 'planes cargados por migración');
insert into empresas (id, nombre, slug) values ('99999999-0000-4000-8000-000000000009', 'Joyería Nueva', 'nueva');
select pg_temp.ok((select count(*) from precios_metal where empresa_id = '99999999-0000-4000-8000-000000000009') = 5, 'empresa nueva arranca con precios del metal');
delete from empresas where id = '99999999-0000-4000-8000-000000000009';
select pg_temp.ok(has_table_privilege('authenticated', 'public.turnos', 'select'), 'la API puede leer las tablas (RLS decide las filas)');
select pg_temp.ok(not has_table_privilege('anon', 'public.ventas', 'select'), 'visitantes sin sesión no leen ventas');
select pg_temp.ok(not has_function_privilege('authenticated', 'public.plataforma_sin_dueno()', 'execute'), 'solo el servidor consulta si la plataforma tiene dueño');
select pg_temp.ok(has_function_privilege('service_role', 'public.plataforma_sin_dueno()', 'execute'), 'la llave de servicio consulta si la plataforma tiene dueño');
select pg_temp.ok(has_function_privilege('authenticated', 'public.mi_empresa()', 'execute') and has_function_privilege('authenticated', 'public.marcar_entrada(uuid, text)', 'execute'), 'usuarios con sesión ejecutan las funciones de la app');
select pg_temp.ok(not has_function_privilege('authenticated', 'public.calcular_extra(uuid)', 'execute'), 'funciones internas siguen cerradas');
update suscripciones set precio_mensual_personalizado = 70000 where empresa_id = '00000000-0000-4000-8000-000000000001';
select pg_temp.ok((select mensual = 70000 and anual is null from precio_de_suscripcion('00000000-0000-4000-8000-000000000001')), 'precio propio del cliente reemplaza el del plan');
update suscripciones set precio_mensual_personalizado = null where empresa_id = '00000000-0000-4000-8000-000000000001';
select pg_temp.ok((select mensual = 249000 from precio_de_suscripcion('00000000-0000-4000-8000-000000000001')), 'sin precio propio se usa el del plan');
\o
\echo DESPLIEGUE OK
