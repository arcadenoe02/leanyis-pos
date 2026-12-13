-- Cambio de plan: subida con prorrateo, bajada programada sin prorrateo.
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
create temp table op10 as select * from opciones_de_plan();
select pg_temp.ok((select count(*) = 3 from op10), 'muestra los 3 planes');
select pg_temp.ok((select tipo = 'actual' from op10 where plan_id = 'joyeria'), 'marca el plan actual');
select pg_temp.ok((select tipo = 'subida' and dias_restantes = 30 and monto = 200000 and inmediato from op10 where plan_id = 'cadena'), 'subida prorratea 30 de 30 días = diferencia completa');
select pg_temp.ok((select tipo = 'bajada' and monto = 0 and motivo like '%sedes%' from op10 where plan_id = 'esencial'), 'bajada bloqueada si hay más sedes que el plan');
select pg_temp.falla($q$ select cambiar_plan('cadena') $q$, 'una subida con saldo exige pagar');
set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select pg_temp.falla($q$ select cambiar_plan('esencial') $q$, 'el asesor no cambia el plan');

-- Subida pagada (webhook)
reset role; set request.jwt.claim.sub = '';
update suscripciones set pagado_hasta = (now() at time zone 'America/Bogota')::date + 14 where empresa_id = :E;
select pg_temp.ok((select monto = 100000 from cotizar_plan_empresa(:E, 'cadena')), 'prorrateo 15 días = la mitad');
select pg_temp.falla($q$ select registrar_subida_plan('00000000-0000-4000-8000-000000000001', 'cadena', 50000, 'wompi:p1') $q$, 'monto menor no sube el plan');
select pg_temp.ok(registrar_subida_plan(:E, 'cadena', 100000, 'wompi:p2') = 'aplicado', 'sube con el pago de la diferencia');
select pg_temp.ok((select plan_id = 'cadena' from suscripciones where empresa_id = :E), 'queda en Cadena');
select pg_temp.ok((select count(*) = 1 from pagos_suscripcion where referencia = 'wompi:p2' and monto = 100000), 'registra el pago del prorrateo');
select pg_temp.ok(registrar_subida_plan(:E, 'cadena', 100000, 'wompi:p2') = 'repetido', 'webhook repetido no duplica');

-- Bajada programada
set role authenticated; set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select pg_temp.ok(cambiar_plan('joyeria') = 'programado', 'bajada queda programada');
select pg_temp.ok((select plan_id = 'cadena' and plan_siguiente = 'joyeria' and plan_siguiente_nombre = 'Joyería' from mi_suscripcion()), 'sigue en Cadena hasta renovar');
select pg_temp.ok((select mensual = 249000 from precio_de_suscripcion(:E)), 'la renovación se cobra al precio nuevo');
select cancelar_cambio_plan();
select pg_temp.ok((select plan_siguiente is null from mi_suscripcion()), 'se puede cancelar la bajada');
select pg_temp.ok(cambiar_plan('joyeria') = 'programado', 'reprograma la bajada');
reset role; set request.jwt.claim.sub = '';
select registrar_pago_suscripcion(:E, 249000, 1, 'manual', 'manual:p3');
select pg_temp.ok((select plan_id = 'joyeria' and plan_siguiente is null from suscripciones where empresa_id = :E), 'la renovación aplica la bajada');
select pg_temp.ok((select count(*) = 1 from cambios_plan where empresa_id = :E and tipo = 'bajada_aplicada'), 'historial registra la bajada aplicada');

-- Precio especial
update suscripciones set precio_mensual_personalizado = 70000, pagado_hasta = (now() at time zone 'America/Bogota')::date + 29 where empresa_id = :E;
update sedes set activa = false where id = '00000000-0000-4000-8000-0000000000a2';
select pg_temp.ok((select tipo = 'subida' and motivo like '%precio especial%' from cotizar_plan_empresa(:E, 'esencial')), 'con precio especial no deja pasar a un plan menor más caro');
update sedes set activa = true where id = '00000000-0000-4000-8000-0000000000a2';
select pg_temp.ok((select monto = 379000 from cotizar_plan_empresa(:E, 'cadena')), 'prorrateo parte del precio especial');

-- Vencida: subida sin cobro, inmediata
update suscripciones set pagado_hasta = (now() at time zone 'America/Bogota')::date - 3 where empresa_id = :E;
select pg_temp.ok((select monto = 0 and inmediato from cotizar_plan_empresa(:E, 'cadena')), 'vencida: subida sin prorrateo');

update suscripciones set plan_id = 'joyeria', plan_siguiente = null, precio_mensual_personalizado = null,
  pagado_hasta = (now() at time zone 'America/Bogota')::date + 30 where empresa_id = :E;
\o
\echo 'CAMBIO DE PLAN OK'
