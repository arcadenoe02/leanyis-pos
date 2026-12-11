-- Fase 3: horarios, marcaciones y horas extra. Se ejecuta después de las pruebas 1 y 2.
\o /dev/null
\set E '''00000000-0000-4000-8000-000000000001'''
\set S1 '''00000000-0000-4000-8000-0000000000a1'''
\set AS '''22222222-2222-4222-8222-222222222222'''
create or replace function pg_temp.ok(c boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(c,false) then raise exception 'FALLA: %', msg; end if; raise notice 'ok  %', msg; end $$;
create or replace function pg_temp.falla(q text, msg text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then raise notice 'ok  % (%)', msg, sqlerrm; return; end;
  raise exception 'FALLA: debía fallar: %', msg;
end $$;

reset role;
update suscripciones set pagado_hasta = (now() at time zone 'America/Bogota')::date + 30;
select pg_temp.ok(domingo_pascua(2026) = '2026-04-05' and domingo_pascua(2027) = '2027-03-28', 'Pascua 2026 y 2027');
select pg_temp.ok((select count(*) from festivos_co(2026)) = 18, '18 festivos al año');
select pg_temp.ok(es_dominical_o_festivo('2026-12-08') and es_dominical_o_festivo('2027-01-11') and not es_dominical_o_festivo('2026-12-09'), 'festivos trasladados (Ley Emiliani)');
select pg_temp.ok(minutos_nocturnos('2026-12-09 17:00-05', '2026-12-09 21:30-05', '19:00', '06:00') = 150, 'franja nocturna desde las 7 p. m.');
select pg_temp.ok(minutos_nocturnos('2026-12-09 23:00-05', '2026-12-10 07:00-05', '19:00', '06:00') = 420, 'nocturno que cruza la medianoche');

set role authenticated;
set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';  -- superadmin
-- Lun a sáb 9:00-17:00 con 1 h de almuerzo = 7 h × 6 = 42 h; domingo descanso
select guardar_horario(:AS, (select jsonb_agg(jsonb_build_object('dia', d, 'descanso', d = 7, 'entrada', '09:00', 'salida', '17:00', 'almuerzo_min', 60)) from generate_series(1, 7) d));
select pg_temp.ok((select sum(minutos_programados(:AS, dia)) from horarios where perfil_id = :AS) = 42 * 60, 'horario de 42 h');
select pg_temp.falla($q$ select guardar_horario('22222222-2222-4222-8222-222222222222', (select jsonb_agg(jsonb_build_object('dia', d, 'descanso', d = 7, 'entrada', '08:00', 'salida', '18:00', 'almuerzo_min', 60)) from generate_series(1, 7) d)) $q$, 'no deja pasar de 42 h');
select pg_temp.falla($q$ select guardar_horario('22222222-2222-4222-8222-222222222222', (select jsonb_agg(jsonb_build_object('dia', d, 'descanso', false, 'entrada', '09:00', 'salida', '14:00', 'almuerzo_min', 0)) from generate_series(1, 7) d)) $q$, 'exige un día de descanso');

set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';  -- asesor
select pg_temp.falla($q$ select guardar_horario('22222222-2222-4222-8222-222222222222', '[]') $q$, 'el asesor no define horarios');
select marcar_entrada(null, 'login');
select pg_temp.ok((select count(*) from turnos where salida_at is null) = 1, 'entrada al iniciar sesión');
select marcar_entrada(null, 'login');
select pg_temp.ok((select count(*) from turnos) = 1, 'no duplica la entrada');
select marcar_salida();
select pg_temp.ok((select count(*) from turnos where salida_at is null) = 0, 'salida registrada');

set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
-- Miércoles 9-dic-2026, 9:00 a 20:00 = 10 h trabajadas (−1 almuerzo) vs 7 programadas = 3 h extra, 1 h nocturna
select corregir_turno(null, :AS, :S1, '2026-12-09 09:00-05', '2026-12-09 20:00-05', 'Inventario de fin de año');
select pg_temp.ok((select minutos_diurna = 120 and minutos_nocturna = 60 and not dominical from horas_extra where fecha = '2026-12-09'), 'extra diurna 2 h + nocturna 1 h');
-- Martes 8-dic-2026 (festivo), 10:00 a 15:00 = 4 h vs 7 programadas: sin extra
select corregir_turno(null, :AS, :S1, '2026-12-08 10:00-05', '2026-12-08 15:00-05', 'Apertura festivo');
select pg_temp.ok(not exists (select 1 from horas_extra where fecha = '2026-12-08'), 'sin extra si no supera lo programado');
-- Domingo (descanso) 13-dic-2026 trabajado 10:00-14:00: todo es extra dominical
select corregir_turno(null, :AS, :S1, '2026-12-13 10:00-05', '2026-12-13 14:00-05', 'Temporada navideña');
select pg_temp.ok((select minutos_diurna = 240 and dominical from horas_extra where fecha = '2026-12-13'), 'domingo de descanso trabajado = extra dominical');
select pg_temp.falla($q$ select corregir_turno(null, '22222222-2222-4222-8222-222222222222', '00000000-0000-4000-8000-0000000000a1', now(), now() - interval '1 hour', 'x') $q$, 'salida antes de la entrada');
select decidir_hora_extra((select id from horas_extra where fecha = '2026-12-09'), true, null);
select pg_temp.ok((select estado from horas_extra where fecha = '2026-12-09') = 'aprobada', 'superadmin aprueba la hora extra');

set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select pg_temp.falla($q$ select decidir_hora_extra((select id from horas_extra where fecha = '2026-12-13'), true, null) $q$, 'el asesor no se aprueba extras');
select pg_temp.ok((select count(*) from turnos) = 4, 'el asesor ve sus turnos');
reset role;
\o
\echo 'PRUEBAS DE TURNOS PASARON'
\o /dev/null
set role authenticated; set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
create temp table rep as select * from reporte_nomina('2026-12-07', '2026-12-13') where nombre = 'Laura G.';
select pg_temp.ok((select min_extra_diurna = 120 and min_extra_nocturna = 60 and min_ord_diurnos = 420 and min_trabajados = 1080 from rep), 'reporte: ordinarias y extras aprobadas');
select pg_temp.ok((select min_ord_dominicales = 240 and extras_pendientes = 1 from rep), 'reporte: festivo trabajado y extra dominical pendiente');
set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select pg_temp.falla($q$ select * from reporte_nomina('2026-12-01', '2026-12-31') $q$, 'el asesor no ve el reporte de nómina');
reset role;
\o
\echo 'REPORTE DE NÓMINA OK'
