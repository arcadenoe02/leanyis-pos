-- Fase 4: puntos de fidelización y taller. Usa la empresa y usuarios de las pruebas anteriores.
\o /dev/null
\set E '''00000000-0000-4000-8000-000000000001'''
\set S1 '''00000000-0000-4000-8000-0000000000a1'''
\set C '''c0000000-0000-4000-8000-000000000001'''
create or replace function pg_temp.ok(c boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(c,false) then raise exception 'FALLA: %', msg; end if; raise notice 'ok  %', msg; end $$;
create or replace function pg_temp.falla(q text, msg text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then raise notice 'ok  % (%)', msg, sqlerrm; return; end;
  raise exception 'FALLA: debía fallar: %', msg;
end $$;

reset role;
update suscripciones set pagado_hasta = (now() at time zone 'America/Bogota')::date + 30 where empresa_id = :E;
select pg_temp.ok((select puntos from clientes where id = :C) = 285, 'separe de $2.850.000 completado da 285 puntos');
select pg_temp.ok((select compras from clientes_resumen where cliente_id = :C) = 1, 'resumen cuenta la compra');

set role authenticated;
set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';  -- asesor sede 1
select abrir_caja(:S1, 100000);
-- Venta de $89.000 pagando $20.000 con puntos (200 puntos) y el resto en efectivo
create temp table r6 as select registrar_venta(:S1, 'contado', :C,
  '[{"producto_id":"d0000000-0000-4000-8000-000000000002","cantidad":1}]',
  '[{"metodo":"puntos","monto":20000},{"metodo":"efectivo","monto":69000}]', null) as v;
select pg_temp.ok((select puntos from clientes where id = :C) = 285 - 200 + 6, 'canje descuenta 200 y lo pagado en efectivo suma 6');
select pg_temp.falla($q$ select registrar_venta('00000000-0000-4000-8000-0000000000a1', 'contado', 'c0000000-0000-4000-8000-000000000001', '[{"producto_id":"d0000000-0000-4000-8000-000000000002","cantidad":1}]', '[{"metodo":"puntos","monto":89000}]', null) $q$, 'no se canjean más puntos de los que tiene');
select pg_temp.falla($q$ select registrar_venta('00000000-0000-4000-8000-0000000000a1', 'contado', null, '[{"producto_id":"d0000000-0000-4000-8000-000000000002","cantidad":1}]', '[{"metodo":"puntos","monto":1000},{"metodo":"efectivo","monto":88000}]', null) $q$, 'canje exige cliente');
select pg_temp.falla($q$ select ajustar_puntos('c0000000-0000-4000-8000-000000000001', 50, 'regalo') $q$, 'asesor no ajusta puntos');

set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';  -- superadmin
select anular_venta((select (v->>'id')::uuid from r6), 'prueba de anulación');
select pg_temp.ok((select puntos from clientes where id = :C) = 285, 'anular devuelve el canje y quita los puntos ganados');
select ajustar_puntos(:C, 15, 'Cumpleaños');
select pg_temp.ok((select puntos from clientes where id = :C) = 300, 'ajuste manual auditado');

-- Taller
set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select pg_temp.falla($q$ select crear_orden_taller('00000000-0000-4000-8000-0000000000a1', 'c0000000-0000-4000-8000-000000000001', 'talla', 'Anillo', 'Subir talla', null, 50000, 20000, null, null, null, 60000, 'efectivo', null) $q$, 'anticipo no supera el valor');
create temp table t6 as select crear_orden_taller(:S1, :C, 'talla', 'Anillo oro 18k', 'Subir de talla 6 a 7', 3.1,
  80000, 35000, 'Don Jairo', null, null, 30000, 'efectivo', null) as o;
select pg_temp.ok((select o->>'numero' from t6) = 'T-000001', 'orden de taller numerada T-000001');
select pg_temp.ok(saldo_orden((select (o->>'id')::uuid from t6)) = 50000, 'anticipo descuenta del saldo');
select avanzar_orden((select (o->>'id')::uuid from t6), 'lista', null);
select pg_temp.falla($q$ select avanzar_orden((select (o->>'id')::uuid from t6), 'entregada', null) $q$, 'no se entrega con saldo pendiente');
select pg_temp.falla($q$ select avanzar_orden((select (o->>'id')::uuid from t6), 'cancelada', 'x') $q$, 'asesor no cancela órdenes');
select pg_temp.falla($q$ select actualizar_orden((select (o->>'id')::uuid from t6), 20000, 0, null, null, null) $q$, 'valor no menor a lo pagado');
select cobrar_orden((select (o->>'id')::uuid from t6), 'nequi', 50000, null, 'N9');
select avanzar_orden((select (o->>'id')::uuid from t6), 'entregada', null);
select pg_temp.ok((select estado = 'entregada' and entregada_at is not null from ordenes_taller where numero = 'T-000001'), 'orden entregada');
select pg_temp.ok(efectivo_esperado((select id from cajas where cerrada_at is null)) = 100000 + 30000, 'anticipo en efectivo entra a la caja');
select pg_temp.falla($q$ insert into ordenes_taller (empresa_id, sede_id, numero, cliente_id, tipo, pieza, trabajo) values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000a1', 'X', 'c0000000-0000-4000-8000-000000000001', 'otro', 'x', 'x') $q$, 'no se escriben órdenes directo');
reset role;
\o
\echo 'CLIENTES Y TALLER OK'
