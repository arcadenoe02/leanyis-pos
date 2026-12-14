-- Turno en vivo: pausas, alarmas, salida anticipada con motivo y alertas a la administración.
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
update suscripciones set pagado_hasta = (now() at time zone 'America/Bogota')::date + 29 where empresa_id = :E;
delete from turnos where perfil_id = '22222222-2222-4222-8222-222222222222';
delete from horarios where perfil_id = '22222222-2222-4222-8222-222222222222';

set role authenticated; set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select pg_temp.ok((mi_turno_en_vivo() ->> 'abierto')::boolean = false, 'sin turno abierto');
select pg_temp.falla($q$ select iniciar_pausa('break') $q$, 'no hay pausa sin turno');
select marcar_entrada(null, 'login');
select pg_temp.ok((mi_turno_en_vivo() ->> 'fin_previsto')::timestamptz > now() + interval '8 hours', 'fin previsto = 8 h + almuerzo');
select programar_alarmas('[{"tipo":"almuerzo","hora":"13:00"},{"tipo":"break","hora":"16:00"}]');
select pg_temp.ok(jsonb_array_length(mi_turno_en_vivo() -> 'alarmas') = 2, 'alarmas guardadas');
select pg_temp.falla($q$ select programar_alarmas('[{"tipo":"siesta","hora":"13:00"}]') $q$, 'alarma no válida');
select iniciar_pausa('break');
select pg_temp.ok(mi_turno_en_vivo() -> 'pausa' ->> 'tipo' = 'break', 'pausa abierta');
select pg_temp.falla($q$ select iniciar_pausa('almuerzo') $q$, 'una pausa a la vez');
reset role; update pausas_turno set inicio_at = now() - interval '40 minutes' where fin_at is null;
set role authenticated; set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select terminar_pausa();
select iniciar_pausa('almuerzo'); select terminar_pausa();
select pg_temp.falla($q$ select iniciar_pausa('almuerzo') $q$, 'un almuerzo por turno');
select pg_temp.falla($q$ select salir_del_turno('') $q$, 'salida anticipada exige motivo');
select salir_del_turno('Cita médica');
select pg_temp.ok((select salida_anticipada and motivo_salida = 'Cita médica' from turnos where perfil_id = auth.uid() order by entrada_at desc limit 1), 'turno cerrado con motivo');
select pg_temp.ok((select count(*) = 0 from alertas_equipo), 'la asesora no ve las alertas');

set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select pg_temp.ok((select count(*) = 2 from alertas_equipo where perfil_id = '22222222-2222-4222-8222-222222222222' and not vista), 'la administración recibe 2 alertas (pausa larga y salida)');
select marcar_alertas_vistas(array(select id from alertas_equipo));
select pg_temp.ok((select bool_and(vista) from alertas_equipo), 'alertas vistas');
reset role;
\o
\echo 'TURNO FLOTANTE OK'
