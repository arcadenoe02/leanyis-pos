-- Tienda 2: pago en línea (Wompi de la joyería) y solicitudes "Tu diseño".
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
-- ---------- Pago en línea ----------
create temp table w9 as select crear_pedido_tienda('leanyis', '[{"producto_id":"d0000000-0000-4000-8000-000000000002","cantidad":1}]',
  '{"nombre":"Luis Gómez","telefono":"3104445566"}') as p;
update pedidos_tienda set forma_pago = 'en_linea', pago_estado = 'pendiente' where id = (select (p->>'id')::uuid from w9);
select pg_temp.ok(registrar_pago_pedido((select (p->>'id')::uuid from w9), 'wompi:1', 'APPROVED', 1000) = 'monto', 'un pago menor al total no aprueba');
select pg_temp.ok((select pago_estado = 'pendiente' from pedidos_tienda where id = (select (p->>'id')::uuid from w9)), 'sigue pendiente tras monto incorrecto');
select pg_temp.ok((select count(*) = 1 from auditoria where accion = 'pago_tienda_monto_incorrecto'), 'audita el monto incorrecto');
select pg_temp.ok(registrar_pago_pedido((select (p->>'id')::uuid from w9), 'wompi:2', 'DECLINED', 89000) = 'rechazado', 'registra rechazo');
select pg_temp.ok(registrar_pago_pedido((select (p->>'id')::uuid from w9), 'wompi:3', 'APPROVED', 89000) = 'aprobado', 'aprueba con el monto completo');
select pg_temp.ok((select pago_estado = 'aprobado' and estado = 'apartado' and pagado_at is not null and pago_transaccion = 'wompi:3'
  from pedidos_tienda where id = (select (p->>'id')::uuid from w9)), 'pedido pagado queda apartado');
select pg_temp.ok(registrar_pago_pedido((select (p->>'id')::uuid from w9), 'wompi:4', 'DECLINED', 89000) = 'aprobado', 'un evento tardío no revierte un pago aprobado');

-- ---------- Tu diseño ----------
select pg_temp.falla($q$ select crear_diseno_tienda('leanyis', '{"nombre":"Sara","telefono":"3001231234","pieza":"Anillo","descripcion":"corto"}', '{}') $q$, 'exige describir la idea');
select pg_temp.falla($q$ select crear_diseno_tienda('leanyis', '{"nombre":"Sara Paz","telefono":"3001231234","pieza":"Anillo","descripcion":"Anillo con esmeralda ovalada"}', array['otra-empresa/x.webp']) $q$, 'no acepta imágenes de otra joyería');
create temp table d9 as select crear_diseno_tienda('leanyis',
  '{"nombre":"Sara Paz","telefono":"300 123 1234","pieza":"Anillo","material":"Oro blanco 18k","talla":"7","fecha_deseada":"2027-02-14","descripcion":"Anillo con esmeralda ovalada y aro delgado"}',
  array['00000000-0000-4000-8000-000000000001/a.webp']) as d;
select pg_temp.ok((select d->>'numero' = 'D-000001' from d9), 'diseño D-000001');
select pg_temp.ok((select telefono = '3001231234' and talla = '7' and fecha_deseada = '2027-02-14' and array_length(imagenes, 1) = 1 from disenos_tienda where numero = 'D-000001'), 'guarda los datos del diseño');
select crear_diseno_tienda('leanyis', '{"nombre":"Sara Paz","telefono":"3001231234","pieza":"Dije","descripcion":"Dije con la inicial S en oro"}', '{}') from generate_series(1, 2);
select pg_temp.falla($q$ select crear_diseno_tienda('leanyis', '{"nombre":"Sara Paz","telefono":"3001231234","pieza":"Dije","descripcion":"Otra idea más para probar"}', '{}') $q$, 'máximo 3 ideas por celular al día');

insert into credenciales_wompi values (:E, 'pub_test_x', 'test_integrity_x', 'test_events_x');
set role authenticated;
set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';  -- asesor
select pg_temp.falla($q$ select crear_diseno_tienda('leanyis', '{}', '{}') $q$, 'usuarios no crean diseños directo');
select pg_temp.falla($q$ select registrar_pago_pedido(gen_random_uuid(), 'x', 'APPROVED', 1) $q$, 'usuarios no registran pagos');
select pg_temp.ok((select count(*) from credenciales_wompi) = 0, 'las llaves Wompi no se exponen');
select pg_temp.ok((select count(*) from disenos_tienda) = 3, 'el equipo ve los diseños');
select cambiar_estado_diseno((select id from disenos_tienda where numero = 'D-000001'), 'cotizado');
select pg_temp.ok((select estado = 'cotizado' from disenos_tienda where numero = 'D-000001'), 'cambia el estado del diseño');
select pg_temp.falla($q$ select cambiar_estado_diseno((select id from disenos_tienda where numero = 'D-000001'), 'inventado') $q$, 'estado no válido');
reset role;
\o
\echo 'TIENDA 2 OK'
