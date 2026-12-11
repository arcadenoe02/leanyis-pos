-- =====================================================================
-- Leanyis POS · Fase 3 · Horarios, marcaciones (turnos), horas extra y recargos
-- =====================================================================
-- Reglas de Colombia (configurables por empresa, verificar con el contador):
--   * Jornada máxima semanal: 42 h desde el 15-jul-2026 (Ley 2101 de 2021).
--   * Trabajo nocturno: 7:00 p. m. a 6:00 a. m. (Ley 2466 de 2025), recargo 35 %.
--   * Hora extra diurna 25 %, nocturna 75 %. Máximo 2 h extra al día y 12 a la semana.
--   * Dominical y festivo: 90 % desde jul-2026 (100 % desde jul-2027).
-- Todas las horas se interpretan en hora de Colombia (America/Bogota).

alter table public.empresas
  add column hora_fin_nocturno time not null default '06:00',
  add column recargo_nocturno_pct integer not null default 35,
  add column extra_diurna_pct integer not null default 25,
  add column extra_nocturna_pct integer not null default 75,
  add column tolerancia_llegada_min integer not null default 10,
  add column max_extra_dia_horas numeric(4,1) not null default 2,
  add column max_extra_semana_horas numeric(4,1) not null default 12,
  add column marcar_al_ingresar boolean not null default true;

-- ---------- Festivos de Colombia (Ley 51 de 1983 "Emiliani" + fechas de Pascua) ----------
create or replace function public.domingo_pascua(p_anio integer)
returns date language plpgsql immutable as $$
declare a int; b int; c int; d int; e int; f int; g int; h int; i int; k int; l int; m int; mes int; dia int;
begin
  a := p_anio % 19; b := p_anio / 100; c := p_anio % 100; d := b / 4; e := b % 4;
  f := (b + 8) / 25; g := (b - f + 1) / 3; h := (19 * a + b - d - g + 15) % 30;
  i := c / 4; k := c % 4; l := (32 + 2 * e + 2 * i - h - k) % 7; m := (a + 11 * h + 22 * l) / 451;
  mes := (h + l - 7 * m + 114) / 31; dia := ((h + l - 7 * m + 114) % 31) + 1;
  return make_date(p_anio, mes, dia);
end $$;

create or replace function public.al_lunes(d date)
returns date language sql immutable as $$
  select d + ((8 - extract(isodow from d)::int) % 7);
$$;

create or replace function public.festivos_co(p_anio integer)
returns table (fecha date, nombre text) language sql immutable as $$
  with p as (select public.domingo_pascua(p_anio) as pascua)
  select * from (values
    (make_date(p_anio, 1, 1), 'Año Nuevo'),
    (public.al_lunes(make_date(p_anio, 1, 6)), 'Reyes Magos'),
    (public.al_lunes(make_date(p_anio, 3, 19)), 'San José'),
    ((select pascua from p) - 3, 'Jueves Santo'),
    ((select pascua from p) - 2, 'Viernes Santo'),
    (make_date(p_anio, 5, 1), 'Día del Trabajo'),
    (public.al_lunes((select pascua from p) + 39), 'Ascensión del Señor'),
    (public.al_lunes((select pascua from p) + 60), 'Corpus Christi'),
    (public.al_lunes((select pascua from p) + 68), 'Sagrado Corazón'),
    (public.al_lunes(make_date(p_anio, 6, 29)), 'San Pedro y San Pablo'),
    (make_date(p_anio, 7, 20), 'Independencia'),
    (make_date(p_anio, 8, 7), 'Batalla de Boyacá'),
    (public.al_lunes(make_date(p_anio, 8, 15)), 'Asunción de la Virgen'),
    (public.al_lunes(make_date(p_anio, 10, 12)), 'Día de la Raza'),
    (public.al_lunes(make_date(p_anio, 11, 1)), 'Todos los Santos'),
    (public.al_lunes(make_date(p_anio, 11, 11)), 'Independencia de Cartagena'),
    (make_date(p_anio, 12, 8), 'Inmaculada Concepción'),
    (make_date(p_anio, 12, 25), 'Navidad')
  ) as t(fecha, nombre);
$$;

create or replace function public.es_dominical_o_festivo(d date)
returns boolean language sql immutable as $$
  select extract(isodow from d) = 7
      or exists (select 1 from public.festivos_co(extract(year from d)::int) f where f.fecha = d);
$$;

-- ---------- Horario semanal (plantilla por persona) ----------
create table public.horarios (
  perfil_id uuid not null references public.perfiles (id) on delete cascade,
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  dia smallint not null check (dia between 1 and 7),          -- 1 = lunes … 7 = domingo
  descanso boolean not null default false,                    -- día de descanso
  entrada time,
  salida time,
  almuerzo_min integer not null default 60 check (almuerzo_min between 0 and 180),
  primary key (perfil_id, dia),
  check (descanso or (entrada is not null and salida is not null and salida > entrada))
);

create or replace function public.minutos_programados(p_perfil uuid, p_dia smallint)
returns integer language sql stable security definer set search_path = public as $$
  select coalesce((select case when descanso then 0
                          else (extract(epoch from (salida - entrada)) / 60)::int - almuerzo_min end
                   from horarios where perfil_id = p_perfil and dia = p_dia), 0);
$$;

-- ---------- Marcaciones ----------
create table public.turnos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  perfil_id uuid not null references public.perfiles (id) on delete cascade,
  sede_id uuid not null references public.sedes (id),
  entrada_at timestamptz not null default now(),
  salida_at timestamptz,
  origen text not null default 'manual' check (origen in ('login', 'manual', 'correccion')),
  nota text,
  corregido_por uuid references auth.users (id),
  check (salida_at is null or salida_at > entrada_at)
);
create unique index un_turno_abierto on public.turnos (perfil_id) where salida_at is null;
create index on public.turnos (empresa_id, entrada_at desc);

-- ---------- Horas extra (se generan al marcar salida; las aprueba la administración) ----------
create table public.horas_extra (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  perfil_id uuid not null references public.perfiles (id) on delete cascade,
  turno_id uuid not null unique references public.turnos (id) on delete cascade,
  fecha date not null,
  minutos_diurna integer not null default 0,
  minutos_nocturna integer not null default 0,
  dominical boolean not null default false,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'rechazada')),
  decidido_por uuid references auth.users (id),
  decidido_at timestamptz,
  nota text,
  created_at timestamptz not null default now()
);
create index on public.horas_extra (empresa_id, estado);

-- Minutos de un intervalo que caen en la franja nocturna (hora de Colombia)
create or replace function public.minutos_nocturnos(p_desde timestamptz, p_hasta timestamptz, p_ini time, p_fin time)
returns integer language plpgsql immutable as $$
declare d date; t integer := 0; a timestamp; b timestamp; s timestamp; e timestamp;
begin
  if p_hasta is null or p_hasta <= p_desde then return 0; end if;
  s := p_desde at time zone 'America/Bogota'; e := p_hasta at time zone 'America/Bogota';
  d := s::date - 1;
  while d <= e::date loop
    a := d + p_ini; b := (d + 1) + p_fin;                       -- noche de d (19:00) a d+1 (06:00)
    t := t + greatest(0, extract(epoch from (least(e, b) - greatest(s, a))) / 60)::int;
    d := d + 1;
  end loop;
  return t;
end $$;

-- Calcula (o recalcula) la hora extra de un turno cerrado
create or replace function public.calcular_extra(p_turno uuid)
returns void language plpgsql security definer set search_path = public as $$
declare t record; emp record; v_fecha date; v_prog integer; v_trab integer; v_extra integer; v_noc integer; v_dom boolean;
begin
  select * into t from turnos where id = p_turno;
  if t.salida_at is null then return; end if;
  select * into emp from empresas where id = t.empresa_id;
  v_fecha := (t.entrada_at at time zone 'America/Bogota')::date;
  v_prog := public.minutos_programados(t.perfil_id, extract(isodow from v_fecha)::smallint);
  v_trab := (extract(epoch from (t.salida_at - t.entrada_at)) / 60)::int
            - coalesce((select almuerzo_min from horarios where perfil_id = t.perfil_id and dia = extract(isodow from v_fecha) and not descanso), 0);
  v_extra := greatest(v_trab - v_prog, 0);
  v_dom := public.es_dominical_o_festivo(v_fecha);
  delete from horas_extra where turno_id = p_turno and estado = 'pendiente';
  if v_extra < 15 or exists (select 1 from horas_extra where turno_id = p_turno) then return; end if;
  -- Las horas extra son las últimas del turno: se mide su parte nocturna
  v_noc := least(v_extra, public.minutos_nocturnos(t.salida_at - make_interval(mins => v_extra), t.salida_at, emp.hora_inicio_nocturno, emp.hora_fin_nocturno));
  insert into horas_extra (empresa_id, perfil_id, turno_id, fecha, minutos_diurna, minutos_nocturna, dominical)
    values (t.empresa_id, t.perfil_id, p_turno, v_fecha, v_extra - v_noc, v_noc, v_dom);
end $$;

create or replace function public.marcar_entrada(p_sede uuid, p_origen text default 'manual')
returns uuid language plpgsql security definer set search_path = public as $$
declare v_emp uuid := public.exigir_escritura(); v_id uuid; v_sede uuid;
begin
  select id into v_id from turnos where perfil_id = auth.uid() and salida_at is null;
  if v_id is not null then return v_id; end if;   -- ya estaba en turno
  v_sede := coalesce(public.mi_sede(), p_sede);
  if not exists (select 1 from sedes where id = v_sede and empresa_id = v_emp and activa) then
    raise exception 'Elige una sede válida para marcar la entrada';
  end if;
  insert into turnos (empresa_id, perfil_id, sede_id, origen)
    values (v_emp, auth.uid(), v_sede, case when p_origen = 'login' then 'login' else 'manual' end)
    returning id into v_id;
  return v_id;
end $$;

create or replace function public.marcar_salida()
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  -- Marcar salida se permite aun en solo lectura, para no dejar turnos abiertos
  update turnos set salida_at = now() where perfil_id = auth.uid() and salida_at is null returning id into v_id;
  if v_id is null then raise exception 'No tienes un turno abierto'; end if;
  perform public.calcular_extra(v_id);
  return v_id;
end $$;

-- Corrección manual (olvidó marcar, error). Superadmin o admin de la sede. Queda auditado.
create or replace function public.corregir_turno(p_turno uuid, p_perfil uuid, p_sede uuid, p_entrada timestamptz, p_salida timestamptz, p_nota text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_emp uuid := public.exigir_escritura(); v_id uuid := p_turno; v_antes jsonb;
begin
  if public.mi_rol() not in ('superadmin', 'admin') then raise exception 'Solo la administración corrige turnos'; end if;
  if coalesce(trim(p_nota), '') = '' then raise exception 'Escribe el motivo de la corrección'; end if;
  if not exists (select 1 from perfiles where id = p_perfil and empresa_id = v_emp) then raise exception 'Persona no válida'; end if;
  if public.mi_rol() = 'admin' and public.mi_sede() is not null and public.mi_sede() <> p_sede then
    raise exception 'Solo puedes corregir turnos de tu sede';
  end if;
  if p_salida is not null and p_salida <= p_entrada then raise exception 'La salida debe ser después de la entrada'; end if;
  if p_turno is null then
    insert into turnos (empresa_id, perfil_id, sede_id, entrada_at, salida_at, origen, nota, corregido_por)
      values (v_emp, p_perfil, p_sede, p_entrada, p_salida, 'correccion', p_nota, auth.uid()) returning id into v_id;
  else
    select to_jsonb(t) into v_antes from turnos t where id = p_turno and empresa_id = v_emp;
    if v_antes is null then raise exception 'Turno no encontrado'; end if;
    update turnos set sede_id = p_sede, entrada_at = p_entrada, salida_at = p_salida, nota = p_nota,
                      origen = 'correccion', corregido_por = auth.uid()
     where id = p_turno;
  end if;
  perform public.calcular_extra(v_id);
  insert into auditoria (empresa_id, usuario_id, accion, detalle)
    values (v_emp, auth.uid(), 'corregir_turno', jsonb_build_object('turno', v_id, 'antes', v_antes, 'entrada', p_entrada, 'salida', p_salida, 'nota', p_nota));
  return v_id;
end $$;

-- Guarda el horario semanal de una persona: p_dias = [{"dia":1,"descanso":false,"entrada":"09:00","salida":"18:00","almuerzo_min":60}, ...]
create or replace function public.guardar_horario(p_perfil uuid, p_dias jsonb)
returns numeric language plpgsql security definer set search_path = public as $$
declare v_emp uuid := public.exigir_escritura(); v_max numeric; v_total numeric; v_sede uuid;
begin
  if public.mi_rol() not in ('superadmin', 'admin') then raise exception 'Solo la administración define horarios'; end if;
  select sede_id into v_sede from perfiles where id = p_perfil and empresa_id = v_emp;
  if not found then raise exception 'Persona no válida'; end if;
  if public.mi_rol() = 'admin' and public.mi_sede() is not null and v_sede is distinct from public.mi_sede() then
    raise exception 'Solo puedes definir horarios de tu sede';
  end if;
  delete from horarios where perfil_id = p_perfil;
  insert into horarios (perfil_id, empresa_id, dia, descanso, entrada, salida, almuerzo_min)
  select p_perfil, v_emp, (d->>'dia')::smallint, coalesce((d->>'descanso')::boolean, false),
         case when coalesce((d->>'descanso')::boolean, false) then null else (d->>'entrada')::time end,
         case when coalesce((d->>'descanso')::boolean, false) then null else (d->>'salida')::time end,
         coalesce((d->>'almuerzo_min')::int, 60)
  from jsonb_array_elements(p_dias) d;
  if not exists (select 1 from horarios where perfil_id = p_perfil and descanso) then
    raise exception 'Asigna al menos un día de descanso a la semana';
  end if;
  select sum(public.minutos_programados(p_perfil, dia)) / 60.0 into v_total from horarios where perfil_id = p_perfil;
  select jornada_semanal_horas into v_max from empresas where id = v_emp;
  if v_total > v_max then
    raise exception 'El horario suma % h y la jornada máxima es % h', round(v_total, 1), v_max;
  end if;
  return v_total;
end $$;

create or replace function public.decidir_hora_extra(p_id uuid, p_aprobar boolean, p_nota text)
returns void language plpgsql security definer set search_path = public as $$
declare v_emp uuid := public.exigir_escritura();
begin
  if public.mi_rol() not in ('superadmin', 'admin') then raise exception 'Solo la administración aprueba horas extra'; end if;
  update horas_extra h set estado = case when p_aprobar then 'aprobada' else 'rechazada' end,
         decidido_por = auth.uid(), decidido_at = now(), nota = p_nota
   where h.id = p_id and h.empresa_id = v_emp
     and (public.mi_rol() = 'superadmin' or public.mi_sede() is null
          or exists (select 1 from perfiles p where p.id = h.perfil_id and p.sede_id = public.mi_sede()));
  if not found then raise exception 'No se encontró la solicitud'; end if;
end $$;

-- ---------- RLS ----------
alter table public.horarios enable row level security;
alter table public.turnos enable row level security;
alter table public.horas_extra enable row level security;

-- Cada quien ve lo suyo; superadmin, admin y contador ven el equipo de la empresa.
create policy "ver" on public.horarios for select
  using (empresa_id = public.mi_empresa() and (perfil_id = auth.uid() or public.mi_rol() in ('superadmin', 'admin', 'contador')));
create policy "ver" on public.turnos for select
  using (empresa_id = public.mi_empresa() and (perfil_id = auth.uid() or public.mi_rol() in ('superadmin', 'admin', 'contador')));
create policy "ver" on public.horas_extra for select
  using (empresa_id = public.mi_empresa() and (perfil_id = auth.uid() or public.mi_rol() in ('superadmin', 'admin', 'contador')));

revoke execute on function public.calcular_extra(uuid) from public, anon, authenticated;

-- ---------- Reporte para nómina ----------
-- Minutos por persona en un rango de fechas (hora de Colombia), separados por tipo de recargo.
-- Las horas extra se pagan solo si están aprobadas; las ordinarias excluyen todo tiempo extra.
create or replace function public.reporte_nomina(p_desde date, p_hasta date)
returns table (perfil_id uuid, nombre text, documento text, turnos integer, min_trabajados integer,
               min_ord_diurnos integer, min_ord_nocturnos integer, min_ord_dominicales integer, min_ord_dominicales_noct integer,
               min_extra_diurna integer, min_extra_nocturna integer, min_extra_dom_diurna integer, min_extra_dom_nocturna integer,
               extras_pendientes integer)
language plpgsql stable security definer set search_path = public as $$
declare v_emp uuid := public.mi_empresa(); v_ini time; v_fin time;
begin
  if public.mi_rol() not in ('superadmin', 'admin', 'contador') then raise exception 'No autorizado'; end if;
  select hora_inicio_nocturno, hora_fin_nocturno into v_ini, v_fin from empresas where id = v_emp;
  return query
  with t as (
    select tu.perfil_id, tu.id,
           (tu.entrada_at at time zone 'America/Bogota')::date as fecha,
           greatest((extract(epoch from (tu.salida_at - tu.entrada_at)) / 60)::int
             - coalesce((select h.almuerzo_min from horarios h where h.perfil_id = tu.perfil_id
                          and h.dia = extract(isodow from (tu.entrada_at at time zone 'America/Bogota'))::int and not h.descanso), 0), 0) as trab,
           public.minutos_nocturnos(tu.entrada_at, tu.salida_at, v_ini, v_fin) as noc
    from turnos tu
    where tu.empresa_id = v_emp and tu.salida_at is not null
      and (tu.entrada_at at time zone 'America/Bogota')::date between p_desde and p_hasta
      and (public.mi_rol() <> 'admin' or public.mi_sede() is null or tu.sede_id = public.mi_sede())
  ), x as (
    select t.*, public.es_dominical_o_festivo(t.fecha) as dom,
           coalesce(he.minutos_diurna, 0) as ed,          -- minutos extra (cualquier estado): no son ordinarios
           coalesce(he.minutos_nocturna, 0) as en,
           coalesce(he.estado = 'aprobada', false) as aprob,
           coalesce(he.estado = 'pendiente', false)::int as pend
    from t left join horas_extra he on he.turno_id = t.id
  )
  select p.id, p.nombre, p.documento, count(x.id)::int, coalesce(sum(x.trab), 0)::int,
         coalesce(sum(case when not x.dom then greatest(x.trab - x.noc - x.ed, 0) end), 0)::int,
         coalesce(sum(case when not x.dom then greatest(x.noc - x.en, 0) end), 0)::int,
         coalesce(sum(case when x.dom then greatest(x.trab - x.noc - x.ed, 0) end), 0)::int,
         coalesce(sum(case when x.dom then greatest(x.noc - x.en, 0) end), 0)::int,
         coalesce(sum(case when not x.dom and x.aprob then x.ed end), 0)::int,
         coalesce(sum(case when not x.dom and x.aprob then x.en end), 0)::int,
         coalesce(sum(case when x.dom and x.aprob then x.ed end), 0)::int,
         coalesce(sum(case when x.dom and x.aprob then x.en end), 0)::int,
         coalesce(sum(x.pend), 0)::int
  from perfiles p left join x on x.perfil_id = p.id
  where p.empresa_id = v_emp and p.activo
    and (public.mi_rol() <> 'admin' or public.mi_sede() is null or p.sede_id = public.mi_sede())
  group by p.id, p.nombre, p.documento
  order by p.nombre;
end $$;
