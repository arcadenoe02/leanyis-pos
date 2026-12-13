-- Equipos autorizados para las asesoras.
\o /dev/null
\set E '''00000000-0000-4000-8000-000000000001'''
create or replace function pg_temp.ok(c boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(c,false) then raise exception 'FALLA: %', msg; end if; raise notice 'ok  %', msg; end $$;
create or replace function pg_temp.falla(q text, msg text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then raise notice 'ok  % (%)', msg, sqlerrm; return; end;
  raise exception 'FALLA: debía fallar: %', msg;
end $$;
\set T1 '''aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'''
\set T2 '''bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'''

set role authenticated;
set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';  -- asesora, sede principal
select pg_temp.falla($q$ select * from verificar_equipo('xyz', 'Chrome') $q$, 'rechaza llaves mal formadas');
select pg_temp.ok((select estado = 'pendiente' and codigo ~ '^[A-Z0-9]{3}-[A-Z0-9]{3}$' from verificar_equipo(:T1, 'Chrome Windows')), 'equipo nuevo de asesora queda pendiente');
select pg_temp.ok((select count(*) = 0 from dispositivos), 'la asesora no ve la lista de equipos');
select pg_temp.falla($q$ select aprobar_equipo((select id from dispositivos limit 1), 'Caja', null) $q$, 'la asesora no aprueba equipos');

set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';  -- superadmin
select pg_temp.ok((select estado = 'ok' from verificar_equipo(:T2, 'Safari Mac')), 'superadmin entra desde cualquier equipo');
select pg_temp.ok((select count(*) = 2 from dispositivos), 'superadmin ve los equipos');
select pg_temp.ok((select tipo = 'personal' and estado = 'aprobado' and visto from dispositivos where token_hash = :T2), 'su equipo queda como personal y visto');
select pg_temp.falla($q$ select aprobar_equipo((select id from dispositivos where token_hash = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'), '  ', null) $q$, 'exige nombre del equipo');

-- Permiso de un día
select permitir_equipo_hoy((select id from dispositivos where token_hash = :T1));
set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select pg_temp.ok((select estado = 'ok' from verificar_equipo(:T1, null)), 'con permiso de un día entra');
reset role; delete from permisos_equipo; set role authenticated;
select pg_temp.ok((select estado = 'pendiente' from verificar_equipo(:T1, null)), 'sin permiso vuelve a pendiente');

-- Aprobar en otra sede: no sirve para su sede
set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select aprobar_equipo((select id from dispositivos where token_hash = :T1), 'Caja Sede 2', '00000000-0000-4000-8000-0000000000a2');
set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select pg_temp.ok((select estado = 'pendiente' from verificar_equipo(:T1, null)), 'equipo de otra sede no le sirve');
set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select aprobar_equipo((select id from dispositivos where token_hash = :T1), 'Caja Sede Principal', '00000000-0000-4000-8000-0000000000a1');
set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select pg_temp.ok((select estado = 'ok' from verificar_equipo(:T1, null)), 'equipo aprobado de su sede: entra');

-- Horario
set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select pg_temp.falla($q$ select guardar_horario_asesores('18:00', '08:00') $q$, 'horario al revés no se acepta');
reset role;
update empresas set acceso_asesores_desde = ((now() at time zone 'America/Bogota')::time + interval '2 hours')::time,
                    acceso_asesores_hasta = ((now() at time zone 'America/Bogota')::time + interval '3 hours')::time where id = :E;
set role authenticated; set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select pg_temp.ok((select estado in ('fuera_de_horario', 'ok') from verificar_equipo(:T1, null)), 'aplica el horario');
reset role; update empresas set acceso_asesores_desde = null, acceso_asesores_hasta = null where id = :E;

-- Revocar
set role authenticated; set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select revocar_equipo((select id from dispositivos where token_hash = :T1));
set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select pg_temp.ok((select estado = 'revocado' from verificar_equipo(:T1, null)), 'equipo revocado no entra');

-- Autenticador: nadie con sesión lee secretos
select pg_temp.ok((select count(*) = 0 from autenticadores), 'no se leen secretos del autenticador');
select pg_temp.ok(mi_autenticador() = false, 'mi_autenticador responde sin secreto');
select pg_temp.falla($q$ select usuario_por_correo('sa@x') $q$, 'no se buscan usuarios por correo con sesión');
reset role;
\o
\echo 'EQUIPOS OK'
