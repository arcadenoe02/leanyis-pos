-- Pruebas de permisos y del bloqueo por mensualidad. Falla con excepción si algo no cuadra.
\o /dev/null
\set E '''00000000-0000-4000-8000-000000000001'''
insert into auth.users values ('11111111-1111-4111-8111-111111111111','sa@x'),('22222222-2222-4222-8222-222222222222','as@x'),('33333333-3333-4333-8333-333333333333','own@x');
insert into perfiles (id, empresa_id, nombre, rol) values ('11111111-1111-4111-8111-111111111111',:E,'Dueña','superadmin');
insert into perfiles (id, empresa_id, sede_id, nombre, rol) values ('22222222-2222-4222-8222-222222222222',:E,'00000000-0000-4000-8000-0000000000a1','Laura','asesor');
insert into plataforma_admins values ('33333333-3333-4333-8333-333333333333');

create function pg_temp.ok(c boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(c,false) then raise exception 'FALLA: %', msg; end if; raise notice 'ok  %', msg; end $$;

set role authenticated;
set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select pg_temp.ok((select count(*) from sedes) = 2, 'asesor ve las sedes de su empresa');
select pg_temp.ok((select count(*) from suscripciones) = 0, 'asesor no ve la suscripción');
update perfiles set rol = 'superadmin' where id = auth.uid();
select pg_temp.ok((select rol from perfiles where id = auth.uid()) = 'asesor', 'asesor no puede subirse de rol');

set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select pg_temp.ok((select estado from mi_suscripcion()) = 'activa', 'suscripción inicial activa');
update perfiles set nombre = 'Laura G.' where id = '22222222-2222-4222-8222-222222222222';
select pg_temp.ok((select nombre from perfiles where id = '22222222-2222-4222-8222-222222222222') = 'Laura G.', 'superadmin edita su equipo');
do $$ begin
  begin insert into sedes (empresa_id, nombre) values ('00000000-0000-4000-8000-000000000001','Sede 3');
        raise exception 'FALLA: se pasó el límite de sedes';
  exception when raise_exception then if sqlerrm like 'FALLA%' then raise; end if; end;
  begin perform registrar_pago_suscripcion('00000000-0000-4000-8000-000000000001', 1, 1, 'manual', 'hack');
        raise exception 'FALLA: la joyería se registró un pago a sí misma';
  exception when raise_exception then if sqlerrm like 'FALLA%' then raise; end if; end;
  raise notice 'ok  límite de sedes y pagos protegidos';
end $$;

reset role;
update suscripciones set pagado_hasta = (now() at time zone 'America/Bogota')::date + 3;
set role authenticated; set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select pg_temp.ok((select estado from mi_suscripcion()) = 'por_vencer', 'aviso 5 días antes');

reset role;
update suscripciones set pagado_hasta = (now() at time zone 'America/Bogota')::date - 3;
set role authenticated; set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select pg_temp.ok((select estado from mi_suscripcion()) = 'gracia', 'gracia los primeros 7 días');
update empresas set telefono = '300' where id = :E;
select pg_temp.ok((select telefono from empresas) = '300', 'en gracia todavía se puede escribir');

reset role;
update suscripciones set pagado_hasta = (now() at time zone 'America/Bogota')::date - 8;
set role authenticated; set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select pg_temp.ok((select estado from mi_suscripcion()) = 'solo_lectura', 'día 8: solo lectura');
update empresas set nombre = 'x' where id = :E;
select pg_temp.ok((select nombre from empresas) = 'Leanyis Jewelry', 'en solo lectura no se escribe');
select pg_temp.ok((select count(*) from perfiles) = 2, 'en solo lectura se sigue consultando');

set request.jwt.claim.sub = '33333333-3333-4333-8333-333333333333';
select registrar_pago_suscripcion(:E, 249000, 1, 'manual', 'ref-1');
select registrar_pago_suscripcion(:E, 249000, 1, 'manual', 'ref-1');
select pg_temp.ok((select count(*) from pagos_suscripcion) = 1, 'pago repetido no se cuenta dos veces');
select pg_temp.ok(estado_de_suscripcion(:E) = 'activa', 'al pagar se reactiva al instante');
select ajustar_suscripcion(:E, null, true, 'prueba');
select pg_temp.ok(estado_de_suscripcion(:E) = 'suspendida', 'suspensión manual');
select ajustar_suscripcion(:E, 5, false, null);
select pg_temp.ok(estado_de_suscripcion(:E) = 'activa', 'reactivación manual');
reset role;
\o
\echo 'TODAS LAS PRUEBAS PASARON'
