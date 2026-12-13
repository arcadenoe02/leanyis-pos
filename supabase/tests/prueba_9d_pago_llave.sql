-- Pago con llave: la joyería reporta, el dueño de la plataforma aprueba o rechaza.
\o /dev/null
\set E '''00000000-0000-4000-8000-000000000001'''
create or replace function pg_temp.ok(c boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(c,false) then raise exception 'FALLA: %', msg; end if; raise notice 'ok  %', msg; end $$;
create or replace function pg_temp.falla(q text, msg text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then raise notice 'ok  % (%)', msg, sqlerrm; return; end;
  raise exception 'FALLA: debía fallar: %', msg;
end $$;

reset role; set request.jwt.claim.sub = '';
update suscripciones set plan_id = 'joyeria', plan_siguiente = null, precio_mensual_personalizado = null,
  pagado_hasta = (now() at time zone 'America/Bogota')::date + 29 where empresa_id = :E;

set role authenticated; set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select pg_temp.ok((select count(*) = 1 from config_plataforma), 'la joyería ve los datos de cobro');
update config_plataforma set llave_breb = 'hack';
select pg_temp.ok((select llave_breb is null from config_plataforma), 'la joyería no cambia la llave');
select pg_temp.falla($q$ select reportar_pago('mensualidad', 1, null, '', null) $q$, 'exige referencia o comprobante');
select pg_temp.falla($q$ select reportar_pago('mensualidad', 1, null, '', 'otra/x.png') $q$, 'no acepta comprobantes de otra empresa');
select reportar_pago('mensualidad', 1, null, 'BRB-123', null);
select pg_temp.ok((select monto = 249000 and estado = 'en_revision' from reportes_pago where referencia = 'BRB-123'), 'el monto lo pone la base de datos');
select reportar_pago('subida', 1, 'cadena', 'BRB-456', null);
select pg_temp.ok((select monto = 200000 and plan_id = 'cadena' from reportes_pago where referencia = 'BRB-456'), 'subida con prorrateo');
select pg_temp.falla($q$ select aprobar_reporte_pago((select id from reportes_pago limit 1)) $q$, 'la joyería no se aprueba sola');
set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select pg_temp.falla($q$ select reportar_pago('mensualidad', 1, null, 'X', null) $q$, 'la asesora no reporta pagos');

set request.jwt.claim.sub = '33333333-3333-4333-8333-333333333333';  -- dueño de la plataforma
update config_plataforma set llave_breb = '@mideas', titular = 'M-Ideas';
select pg_temp.ok((select llave_breb = '@mideas' from config_plataforma), 'el dueño configura la llave');
select aprobar_reporte_pago((select id from reportes_pago where referencia = 'BRB-123'));
select pg_temp.ok((select pagado_hasta >= (now() at time zone 'America/Bogota')::date + 58 from suscripciones where empresa_id = :E), 'al aprobar se extiende un mes');
select pg_temp.ok((select count(*) = 1 from pagos_suscripcion where proveedor = 'llave' and monto = 249000), 'queda en el historial como llave');
select pg_temp.falla($q$ select aprobar_reporte_pago((select id from reportes_pago where referencia = 'BRB-123')) $q$, 'no se aprueba dos veces');
select rechazar_reporte_pago((select id from reportes_pago where referencia = 'BRB-456'), 'No llegó la transferencia');
select pg_temp.ok((select estado = 'rechazado' and nota like 'No llegó%' from reportes_pago where referencia = 'BRB-456'), 'rechazo con motivo');
select pg_temp.ok((select plan_id = 'joyeria' from suscripciones where empresa_id = :E), 'rechazado no sube el plan');

reset role; set request.jwt.claim.sub = '';
update config_plataforma set llave_breb = null, titular = null;
update suscripciones set pagado_hasta = (now() at time zone 'America/Bogota')::date + 30 where empresa_id = :E;
\o
\echo 'PAGO CON LLAVE OK'
