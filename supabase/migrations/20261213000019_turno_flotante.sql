-- Turno en vivo: pausas (almuerzo y break), alarmas que programa la asesora,
-- salida anticipada con motivo y alertas para la administración.

alter table public.empresas
  add column if not exists break_min integer not null default 15 check (break_min between 5 and 60),
  add column if not exists turno_horas numeric(4,2) not null default 8 check (turno_horas between 1 and 16);

alter table public.turnos
  add column if not exists alarmas jsonb not null default '[]'::jsonb,   -- [{"tipo":"almuerzo","hora":"13:00"}, ...]
  add column if not exists motivo_salida text,
  add column if not exists salida_anticipada boolean not null default false;

-- ---------- Pausas ----------
create table if not exists public.pausas_turno (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  perfil_id uuid not null references public.perfiles (id) on delete cascade,
  turno_id uuid not null references public.turnos (id) on delete cascade,
  tipo text not null check (tipo in ('almuerzo', 'break')),
  inicio_at timestamptz not null default now(),
  fin_at timestamptz,
  minutos_previstos integer not null,
  check (fin_at is null or fin_at >= inicio_at)
);
create unique index if not exists un_pausa_abierta on public.pausas_turno (perfil_id) where fin_at is null;
create index if not exists pausas_turno_turno on public.pausas_turno (turno_id);
alter table public.pausas_turno enable row level security;
drop policy if exists "ver" on public.pausas_turno;
create policy "ver" on public.pausas_turno for select
  using (empresa_id = public.mi_empresa() and (perfil_id = auth.uid() or public.mi_rol() in ('superadmin', 'admin', 'contador')));

-- ---------- Alertas para la administración ----------
create table if not exists public.alertas_equipo (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  sede_id uuid references public.sedes (id),
  perfil_id uuid not null references public.perfiles (id) on delete cascade,
  turno_id uuid references public.turnos (id) on delete cascade,
  tipo text not null check (tipo in ('salida_anticipada', 'pausa_larga')),
  mensaje text not null,
  motivo text,
  vista boolean not null default false,
  vista_por uuid references auth.users (id),
  created_at timestamptz not null default now()
);
create index if not exists alertas_equipo_empresa on public.alertas_equipo (empresa_id, vista, created_at desc);
alter table public.alertas_equipo enable row level security;
drop policy if exists "ver" on public.alertas_equipo;
create policy "ver" on public.alertas_equipo for select
  using (empresa_id = public.mi_empresa() and (
    public.mi_rol() = 'superadmin'
    or (public.mi_rol() = 'admin' and (public.mi_sede() is null or sede_id = public.mi_sede()))
  ));

-- Hora en que termina el turno abierto: la salida del horario de hoy, o entrada + horas de turno + almuerzo.
create or replace function public.fin_previsto_turno(p_turno uuid)
returns timestamptz language sql stable security definer set search_path = public as $$
  select coalesce(
    (select ((t.entrada_at at time zone 'America/Bogota')::date + h.salida) at time zone 'America/Bogota'
       from horarios h where h.perfil_id = t.perfil_id and not h.descanso
        and h.dia = extract(isodow from (t.entrada_at at time zone 'America/Bogota'))::smallint
        and ((t.entrada_at at time zone 'America/Bogota')::date + h.salida) at time zone 'America/Bogota' > t.entrada_at),
    t.entrada_at + make_interval(mins => (e.turno_horas * 60)::int
      + coalesce((select h.almuerzo_min from horarios h where h.perfil_id = t.perfil_id and not h.descanso
                   and h.dia = extract(isodow from (t.entrada_at at time zone 'America/Bogota'))::smallint), 60)))
  from turnos t join empresas e on e.id = t.empresa_id where t.id = p_turno;
$$;

-- Estado del turno de quien consulta (para el botón flotante).
create or replace function public.mi_turno_en_vivo()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare t record; p record; v_alm integer; v_break integer;
begin
  select * into t from turnos where perfil_id = auth.uid() and salida_at is null;
  select break_min into v_break from empresas where id = public.mi_empresa();
  select coalesce((select almuerzo_min from horarios where perfil_id = auth.uid() and not descanso
                    and dia = extract(isodow from (now() at time zone 'America/Bogota'))::smallint), 60) into v_alm;
  if t.id is null then
    return jsonb_build_object('abierto', false, 'almuerzo_min', v_alm, 'break_min', v_break);
  end if;
  select * into p from pausas_turno where turno_id = t.id and fin_at is null;
  return jsonb_build_object(
    'abierto', true, 'turno_id', t.id, 'entrada_at', t.entrada_at, 'fin_previsto', public.fin_previsto_turno(t.id),
    'alarmas', t.alarmas, 'almuerzo_min', v_alm, 'break_min', v_break,
    'pausa', case when p.id is null then null else jsonb_build_object('tipo', p.tipo, 'inicio_at', p.inicio_at, 'minutos', p.minutos_previstos) end,
    'pausas', coalesce((select jsonb_agg(jsonb_build_object('tipo', x.tipo, 'inicio_at', x.inicio_at, 'fin_at', x.fin_at) order by x.inicio_at)
                        from pausas_turno x where x.turno_id = t.id), '[]'::jsonb));
end $$;

create or replace function public.programar_alarmas(p_alarmas jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare a jsonb;
begin
  if jsonb_typeof(p_alarmas) <> 'array' or jsonb_array_length(p_alarmas) > 6 then raise exception 'Máximo 6 alarmas'; end if;
  for a in select * from jsonb_array_elements(p_alarmas) loop
    if coalesce(a->>'tipo', '') not in ('almuerzo', 'break') or coalesce(a->>'hora', '') !~ '^([01]\d|2[0-3]):[0-5]\d$' then
      raise exception 'Alarma no válida';
    end if;
  end loop;
  update turnos set alarmas = p_alarmas where perfil_id = auth.uid() and salida_at is null;
  if not found then raise exception 'No tienes un turno abierto'; end if;
end $$;

create or replace function public.iniciar_pausa(p_tipo text)
returns void language plpgsql security definer set search_path = public as $$
declare t record; v_min integer;
begin
  if p_tipo not in ('almuerzo', 'break') then raise exception 'Pausa no válida'; end if;
  select * into t from turnos where perfil_id = auth.uid() and salida_at is null;
  if t.id is null then raise exception 'Primero inicia tu turno'; end if;
  if exists (select 1 from pausas_turno where perfil_id = auth.uid() and fin_at is null) then raise exception 'Ya estás en una pausa'; end if;
  if p_tipo = 'almuerzo' and exists (select 1 from pausas_turno where turno_id = t.id and tipo = 'almuerzo') then
    raise exception 'Ya tomaste tu almuerzo en este turno';
  end if;
  v_min := (public.mi_turno_en_vivo() ->> case when p_tipo = 'almuerzo' then 'almuerzo_min' else 'break_min' end)::int;
  insert into pausas_turno (empresa_id, perfil_id, turno_id, tipo, minutos_previstos)
    values (t.empresa_id, auth.uid(), t.id, p_tipo, v_min);
end $$;

create or replace function public.terminar_pausa()
returns integer language plpgsql security definer set search_path = public as $$
declare p record; v_min integer; t record; v_nombre text;
begin
  update pausas_turno set fin_at = now() where perfil_id = auth.uid() and fin_at is null returning * into p;
  if p.id is null then raise exception 'No estás en una pausa'; end if;
  v_min := ceil(extract(epoch from (p.fin_at - p.inicio_at)) / 60)::int;
  if v_min > p.minutos_previstos + 10 then
    select * into t from turnos where id = p.turno_id;
    select nombre into v_nombre from perfiles where id = p.perfil_id;
    insert into alertas_equipo (empresa_id, sede_id, perfil_id, turno_id, tipo, mensaje)
      values (p.empresa_id, t.sede_id, p.perfil_id, p.turno_id, 'pausa_larga',
              format('%s tomó %s min de %s (tenía %s min).', v_nombre, v_min, p.tipo, p.minutos_previstos));
  end if;
  return v_min;
end $$;

-- Salida desde el botón flotante. Antes de la hora prevista exige motivo y avisa a la administración.
create or replace function public.salir_del_turno(p_motivo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t record; v_fin timestamptz; v_ant boolean; v_nombre text;
begin
  select * into t from turnos where perfil_id = auth.uid() and salida_at is null;
  if t.id is null then raise exception 'No tienes un turno abierto'; end if;
  v_fin := public.fin_previsto_turno(t.id);
  v_ant := now() < v_fin - interval '10 minutes';
  if v_ant and length(coalesce(trim(p_motivo), '')) < 4 then
    raise exception 'Tu turno termina a las %. Escribe el motivo de tu salida.', to_char(v_fin at time zone 'America/Bogota', 'FMHH12:MI a.m.');
  end if;
  update pausas_turno set fin_at = now() where perfil_id = auth.uid() and fin_at is null;
  update turnos set motivo_salida = nullif(trim(p_motivo), ''), salida_anticipada = v_ant where id = t.id;
  perform public.marcar_salida();
  if v_ant then
    select nombre into v_nombre from perfiles where id = t.perfil_id;
    insert into alertas_equipo (empresa_id, sede_id, perfil_id, turno_id, tipo, mensaje, motivo)
      values (t.empresa_id, t.sede_id, t.perfil_id, t.id, 'salida_anticipada',
              format('%s salió a las %s; su turno terminaba a las %s', v_nombre,
                     to_char(now() at time zone 'America/Bogota', 'FMHH12:MI a.m.'), to_char(v_fin at time zone 'America/Bogota', 'FMHH12:MI a.m.')),
              trim(p_motivo));
  end if;
  return jsonb_build_object('anticipada', v_ant, 'fin_previsto', v_fin);
end $$;

create or replace function public.marcar_alertas_vistas(p_ids uuid[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.mi_rol() not in ('superadmin', 'admin') then raise exception 'Solo la administración'; end if;
  update alertas_equipo set vista = true, vista_por = auth.uid()
   where id = any (p_ids) and empresa_id = public.mi_empresa()
     and (public.mi_rol() = 'superadmin' or public.mi_sede() is null or sede_id = public.mi_sede());
end $$;

revoke execute on function public.fin_previsto_turno(uuid) from public, anon;
