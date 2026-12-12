-- Fase 4: numeración DIAN (documento equivalente POS). Usa datos de las pruebas anteriores.
\o /dev/null
\set E '''00000000-0000-4000-8000-000000000001'''
create or replace function pg_temp.ok(c boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(c,false) then raise exception 'FALLA: %', msg; end if; raise notice 'ok  %', msg; end $$;
create or replace function pg_temp.falla(q text, msg text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then raise notice 'ok  % (%)', msg, sqlerrm; return; end;
  raise exception 'FALLA: debía fallar: %', msg;
end $$;

reset role;
create temp table vp as select id from ventas where empresa_id = :E and estado in ('pagada', 'separe_completado') order by created_at limit 1;
select pg_temp.falla($q$ select reservar_documento_dian((select id from vp)) $q$, 'sin configuración no se reserva número');
insert into config_dian (empresa_id, activo, resolucion_numero, prefijo, numero_desde, numero_hasta, siguiente_numero)
  values (:E, true, '18760000001', 'LJ', 990000000, 990000001, 990000000);
create temp table d1 as select (reservar_documento_dian((select id from vp))).*;
select pg_temp.ok((select numero = 990000000 and prefijo = 'LJ' and estado = 'pendiente' from d1), 'reserva el primer número de la resolución');
select pg_temp.ok((select (reservar_documento_dian((select id from vp))).numero) = 990000000, 'reintentar no gasta otro número');
select pg_temp.ok((select siguiente_numero from config_dian where empresa_id = :E) = 990000001, 'avanza el consecutivo');
select pg_temp.falla($q$ select reservar_documento_dian((select id from ventas where estado = 'anulada' limit 1)) $q$, 'venta anulada no se emite');
delete from documentos_dian; update config_dian set siguiente_numero = 990000002 where empresa_id = :E;
select pg_temp.falla($q$ select reservar_documento_dian((select id from vp)) $q$, 'rango agotado');
update config_dian set siguiente_numero = 990000001, vigente_hasta = current_date - 3 where empresa_id = :E;
select pg_temp.falla($q$ select reservar_documento_dian((select id from vp)) $q$, 'resolución vencida');
update config_dian set vigente_hasta = null where empresa_id = :E;
select reservar_documento_dian((select id from vp));
insert into credenciales_dian values (:E, 'secreto');
grant select on vp to authenticated;

set role authenticated;
set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';  -- superadmin de la joyería
select pg_temp.falla($q$ select reservar_documento_dian((select id from vp)) $q$, 'usuarios no llaman la reserva directo');
select pg_temp.ok((select count(*) from credenciales_dian) = 0, 'nadie lee la llave del proveedor');
update config_dian set siguiente_numero = 1;
select pg_temp.ok((select siguiente_numero from config_dian) = 990000002, 'solo la plataforma cambia la configuración');
select pg_temp.ok((select count(*) from documentos_dian) = 1, 'la joyería ve sus documentos');
reset role;
\o
\echo 'DIAN OK'
