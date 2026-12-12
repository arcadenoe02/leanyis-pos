-- Fase 5: pedidos de la tienda en línea.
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
update suscripciones set pagado_hasta = (now() at time zone 'America/Bogota')::date + 30 where empresa_id = :E;
select pg_temp.falla($q$ select crear_pedido_tienda('leanyis', '[{"producto_id":"d0000000-0000-4000-8000-000000000002","cantidad":1}]', '{"nombre":"Ana Ruiz","telefono":"3001112233"}') $q$, 'tienda cerrada no recibe pedidos');
update empresas set tienda_activa = true where id = :E;
select pg_temp.falla($q$ select crear_pedido_tienda('leanyis', '[{"producto_id":"d0000000-0000-4000-8000-000000000002","cantidad":1}]', '{"nombre":"Ana Ruiz","telefono":"3001112233"}') $q$, 'pieza no publicada');
update productos set publicado_tienda = true, precio = 89000 where id = 'd0000000-0000-4000-8000-000000000002';
update productos set publicado_tienda = true where id = 'd0000000-0000-4000-8000-000000000001';
create temp table w as select crear_pedido_tienda('leanyis', '[{"producto_id":"d0000000-0000-4000-8000-000000000002","cantidad":2,"precio":1}]',
  '{"nombre":"Ana Ruiz","telefono":"300 111 2233","entrega":"envio","ciudad":"Cali","direccion":"Cra 1 # 2-3"}') as p;
select pg_temp.ok((select p->>'numero' = 'W-000001' and (p->>'total')::int = 178000 from w), 'pedido W-000001 con precio de la base, no del navegador');
select pg_temp.ok((select telefono = '3001112233' and entrega = 'envio' and estado = 'nuevo' from pedidos_tienda where numero = 'W-000001'), 'guarda celular limpio y entrega');
select pg_temp.falla($q$ select crear_pedido_tienda('leanyis', '[{"producto_id":"d0000000-0000-4000-8000-000000000001","cantidad":5}]', '{"nombre":"Ana Ruiz","telefono":"3001112233"}') $q$, 'no pide más de lo disponible');
select crear_pedido_tienda('leanyis', '[{"producto_id":"d0000000-0000-4000-8000-000000000002","cantidad":1}]', '{"nombre":"Ana Ruiz","telefono":"3001112233"}') from generate_series(1, 4);
select pg_temp.falla($q$ select crear_pedido_tienda('leanyis', '[{"producto_id":"d0000000-0000-4000-8000-000000000002","cantidad":1}]', '{"nombre":"Ana Ruiz","telefono":"3001112233"}') $q$, 'máximo 5 pedidos por celular al día');

set role authenticated;
set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';  -- asesor
select pg_temp.falla($q$ select crear_pedido_tienda('leanyis', '[]', '{}') $q$, 'usuarios no crean pedidos directo');
select pg_temp.ok((select count(*) from pedidos_tienda) = 5, 'el equipo ve los pedidos');
select cambiar_estado_pedido((select id from pedidos_tienda where numero = 'W-000001'), 'vendido', 'V-000009');
select pg_temp.ok((select estado = 'vendido' and venta_numero = 'V-000009' from pedidos_tienda where numero = 'W-000001'), 'marca vendido con número de venta');
reset role;
\o
\echo 'TIENDA OK'
