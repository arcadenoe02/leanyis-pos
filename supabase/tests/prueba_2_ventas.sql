-- Fase 2: inventario, caja, ventas, separes. Se ejecuta después de prueba_1_base.sql (mismos usuarios).
\o /dev/null
\set E '''00000000-0000-4000-8000-000000000001'''
\set S1 '''00000000-0000-4000-8000-0000000000a1'''
\set S2 '''00000000-0000-4000-8000-0000000000a2'''
create or replace function pg_temp.ok(c boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(c,false) then raise exception 'FALLA: %', msg; end if; raise notice 'ok  %', msg; end $$;
create or replace function pg_temp.falla(q text, msg text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then raise notice 'ok  % (%)', msg, sqlerrm; return; end;
  raise exception 'FALLA: debía fallar: %', msg;
end $$;

reset role;
update perfiles set rol = 'asesor', sede_id = :S1 where id = '22222222-2222-4222-8222-222222222222';
insert into clientes (id, empresa_id, nombre, documento) values ('c0000000-0000-4000-8000-000000000001', :E, 'Paola Castaño', '1010');

set role authenticated;
set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';  -- superadmin
insert into productos (id, empresa_id, codigo, nombre, material, precio)
  values ('d0000000-0000-4000-8000-000000000001', :E, sugerir_codigo('Anillo'), 'Solitario esmeralda', 'oro', 2850000),
         ('d0000000-0000-4000-8000-000000000002', :E, sugerir_codigo('Dije'), 'Dije mantis', 'laminado', 89000);
select pg_temp.ok((select codigo from productos where nombre = 'Solitario esmeralda') = 'LJ-AN-0001', 'código alfanumérico sugerido LJ-AN-0001');
select mover_inventario('d0000000-0000-4000-8000-000000000001', :S1, 2, 'entrada', 'compra');
select mover_inventario('d0000000-0000-4000-8000-000000000002', :S1, 5, 'entrada', 'compra');
select pg_temp.ok((select cantidad from stock where producto_id = 'd0000000-0000-4000-8000-000000000001') = 2, 'entrada suma stock');
select trasladar('d0000000-0000-4000-8000-000000000002', :S1, :S2, 2, null);
select pg_temp.ok((select cantidad from stock where producto_id = 'd0000000-0000-4000-8000-000000000002' and sede_id = :S2) = 2, 'traslado entre sedes');

set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';  -- asesor sede 1
select pg_temp.falla($q$ insert into productos (empresa_id, codigo, nombre, material, precio) values ('00000000-0000-4000-8000-000000000001','X-1','x','oro',1) $q$, 'asesor no crea productos');
select pg_temp.falla($q$ select mover_inventario('d0000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000a1', 5, 'entrada', null) $q$, 'asesor no mueve inventario');
select pg_temp.falla($q$ select registrar_venta('00000000-0000-4000-8000-0000000000a1', 'contado', null, '[{"producto_id":"d0000000-0000-4000-8000-000000000002","cantidad":1}]', '[{"metodo":"efectivo","monto":89000}]', null) $q$, 'sin caja abierta no se vende');
select abrir_caja(:S1, 300000);
select pg_temp.falla($q$ select abrir_caja('00000000-0000-4000-8000-0000000000a2', 0) $q$, 'asesor no abre caja de otra sede');
select pg_temp.falla($q$ select registrar_venta('00000000-0000-4000-8000-0000000000a1', 'contado', null, '[{"producto_id":"d0000000-0000-4000-8000-000000000002","cantidad":1}]', '[{"metodo":"efectivo","monto":50000}]', null) $q$, 'pagos deben sumar el total');
select pg_temp.falla($q$ select registrar_venta('00000000-0000-4000-8000-0000000000a1', 'contado', null, '[{"producto_id":"d0000000-0000-4000-8000-000000000002","cantidad":9}]', '[{"metodo":"efectivo","monto":801000}]', null) $q$, 'no se vende más de lo que hay');
create temp table r as select registrar_venta(:S1, 'contado', null,
  '[{"producto_id":"d0000000-0000-4000-8000-000000000002","cantidad":2,"descuento":8000}]',
  '[{"metodo":"efectivo","monto":100000,"recibido":120000},{"metodo":"nequi","monto":70000,"referencia":"N123"}]', null) as v;
select pg_temp.ok((select (v->>'total')::int = 170000 and (v->>'cambio')::int = 20000 and v->>'numero' = 'V-000001' from r), 'venta mixta con descuento y cambio');
select pg_temp.ok((select cantidad from stock where producto_id = 'd0000000-0000-4000-8000-000000000002' and sede_id = :S1) = 1, 'venta descuenta stock');
select pg_temp.falla($q$ select registrar_venta('00000000-0000-4000-8000-0000000000a1', 'separe', 'c0000000-0000-4000-8000-000000000001', '[{"producto_id":"d0000000-0000-4000-8000-000000000001","cantidad":1}]', '[{"metodo":"efectivo","monto":100000}]', null) $q$, 'abono mínimo del separe');
create temp table s as select registrar_venta(:S1, 'separe', 'c0000000-0000-4000-8000-000000000001',
  '[{"producto_id":"d0000000-0000-4000-8000-000000000001","cantidad":1}]', '[{"metodo":"tarjeta_debito","monto":855000}]', null) as v;
select pg_temp.ok((select estado = 'separe_activo' and vence_el is not null from ventas where numero = 'PS-000001'), 'separe creado con vencimiento');
select pg_temp.ok((select cantidad from stock where producto_id = 'd0000000-0000-4000-8000-000000000001' and sede_id = :S1) = 1, 'separe aparta la pieza');
select pg_temp.ok((select saldo_venta((select (v->>'id')::uuid from s))) = 1995000, 'saldo del separe');
select registrar_abono((select (v->>'id')::uuid from s), 'nequi', 1000000, null, null);
select pg_temp.falla($q$ select registrar_abono((select (v->>'id')::uuid from s), 'nequi', 2000000, null, null) $q$, 'abono mayor al saldo');
select registrar_abono((select (v->>'id')::uuid from s), 'efectivo', 995000, 1000000, null);
select pg_temp.ok((select estado from ventas where numero = 'PS-000001') = 'separe_completado', 'separe completo al pagar todo');
select marcar_entregado((select (v->>'id')::uuid from s));
select pg_temp.falla($q$ select anular_venta((select (v->>'id')::uuid from r), 'error') $q$, 'asesor no anula ventas');

set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select anular_venta((select (v->>'id')::uuid from r), 'Cliente se arrepintió');
select pg_temp.ok((select cantidad from stock where producto_id = 'd0000000-0000-4000-8000-000000000002' and sede_id = :S1) = 3, 'anular devuelve stock');
select pg_temp.falla($q$ select anular_venta((select (v->>'id')::uuid from s), 'x') $q$, 'no se anula un separe ya entregado');
select pg_temp.ok(efectivo_esperado((select id from cajas where cerrada_at is null)) = 300000 + 995000, 'efectivo esperado excluye pagos anulados');
select pg_temp.ok(cerrar_caja((select id from cajas where cerrada_at is null), 1290000, null) = -5000, 'cierre de caja calcula faltante');

reset role;
update suscripciones set pagado_hasta = (now() at time zone 'America/Bogota')::date - 9;
set role authenticated; set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select pg_temp.falla($q$ select abrir_caja('00000000-0000-4000-8000-0000000000a1', 0) $q$, 'en solo lectura no se abre caja ni se vende');
select pg_temp.ok((select count(*) from ventas) = 2, 'en solo lectura se consultan las ventas');
reset role;
\o
\echo 'PRUEBAS DE VENTAS PASARON'
