-- Empresa demo y vista por rol del dueño de la plataforma.
\o /dev/null
\set D '''00000000-0000-4000-8000-0000000000d0'''
\set E '''00000000-0000-4000-8000-000000000001'''
\set OWN '''33333333-3333-4333-8333-333333333333'''
create or replace function pg_temp.ok(c boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(c,false) then raise exception 'FALLA: %', msg; end if; raise notice 'ok  %', msg; end $$;
create or replace function pg_temp.falla(q text, msg text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then raise notice 'ok  % (%)', msg, sqlerrm; return; end;
  raise exception 'FALLA: debía fallar: %', msg;
end $$;
reset role;
select pg_temp.ok((select count(*) from productos where empresa_id = :D) = 20 and (select sum(cantidad) from stock where empresa_id = :D) = 87, 'demo con piezas y stock ficticios');
select pg_temp.falla($$insert into perfiles (id, empresa_id, nombre, rol) values ('33333333-3333-4333-8333-333333333333', '00000000-0000-4000-8000-000000000001', 'x', 'superadmin')$$, 'el dueño no puede tener perfil en un cliente real');

set role authenticated; set request.jwt.claim.sub = '33333333-3333-4333-8333-333333333333';
select entrar_demo('asesor');
select pg_temp.ok(mi_empresa() = :D and mi_rol() = 'asesor' and mi_sede() is not null, 'entra a la demo como asesor con sede');
select pg_temp.ok((select count(*) from productos) = 20, 'en la demo solo ve piezas de la demo');
select pg_temp.ok((select count(*) from ventas where empresa_id = :E) = 0 and (select count(*) from clientes where empresa_id = :E) = 0, 'no ve datos de clientes reales desde la demo');
select pg_temp.ok((select count(*) from sedes) = 2 and (select count(*) from perfiles) = 1, 'desde la demo no ve sedes ni equipo de clientes');
select entrar_demo('contador');
select pg_temp.ok(mi_rol() = 'contador', 'cambia a contador');
select entrar_demo('superadmin');
select pg_temp.ok(mi_rol() = 'superadmin', 'cambia a superadmin');

set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select pg_temp.falla($$select entrar_demo('superadmin')$$, 'una clienta no puede entrar a la demo');
select pg_temp.ok((select count(*) from productos where empresa_id = '00000000-0000-4000-8000-0000000000d0') = 0, 'los clientes no ven la demo');
reset role;
\o
\echo DEMO OK
