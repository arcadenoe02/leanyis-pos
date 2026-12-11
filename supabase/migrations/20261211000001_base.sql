-- =====================================================================
-- Leanyis POS · Fase 1 · Base multiempresa, roles, sedes y suscripción
-- =====================================================================
-- Diseño:
--   * Multiempresa (SaaS): cada joyería es una "empresa". Leanyis es la primera.
--   * Toda tabla de negocio lleva empresa_id y se protege con RLS.
--   * El estado de la mensualidad se CALCULA desde fechas (no depende de un cron):
--       activa -> por_vencer (≤5 días) -> gracia (1..dias_gracia) -> solo_lectura
--     y "suspendida" si el dueño de la plataforma la suspende a mano.
--   * Escribir exige puede_escribir(empresa); leer y exportar siempre se permite.

create extension if not exists pgcrypto;

-- ---------- Tipos ----------
create type public.rol_usuario as enum ('superadmin', 'admin', 'asesor', 'contador');
create type public.estado_suscripcion as enum ('activa', 'por_vencer', 'gracia', 'solo_lectura', 'suspendida');

-- ---------- Plataforma (tú, el dueño del SaaS) ----------
create table public.plataforma_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.planes (
  id text primary key,
  nombre text not null,
  precio_mensual integer not null check (precio_mensual >= 0),      -- COP
  precio_anual integer check (precio_anual >= 0),                    -- COP, con descuento
  max_sedes integer not null default 1,
  max_usuarios integer not null default 5,
  tienda_en_linea boolean not null default false,
  activo boolean not null default true,
  orden integer not null default 0
);

-- ---------- Empresas y sedes ----------
create table public.empresas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  nit text,
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  email_facturacion text,
  telefono text,
  whatsapp text,
  -- Jornada laboral configurable (Ley 2101: 42 h desde jul-2026)
  jornada_semanal_horas numeric(4,1) not null default 42 check (jornada_semanal_horas between 1 and 60),
  hora_inicio_nocturno time not null default '19:00',
  recargo_dominical_pct integer not null default 90,
  created_at timestamptz not null default now()
);

create table public.sedes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  nombre text not null,
  direccion text,
  ciudad text,
  telefono text,
  whatsapp text,
  activa boolean not null default true,
  created_at timestamptz not null default now(),
  unique (empresa_id, nombre)
);
create index on public.sedes (empresa_id);

create table public.perfiles (
  id uuid primary key references auth.users (id) on delete cascade,
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  sede_id uuid references public.sedes (id) on delete set null,  -- null = todas las sedes
  nombre text not null,
  documento text,
  telefono text,
  rol public.rol_usuario not null default 'asesor',
  activo boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.perfiles (empresa_id);

-- ---------- Suscripción ----------
create table public.suscripciones (
  empresa_id uuid primary key references public.empresas (id) on delete cascade,
  plan_id text not null references public.planes (id),
  ciclo text not null default 'mensual' check (ciclo in ('mensual', 'anual')),
  pagado_hasta date not null,                 -- último día cubierto
  dias_gracia integer not null default 7 check (dias_gracia between 0 and 60),
  dias_aviso integer not null default 5 check (dias_aviso between 0 and 30),
  suspendida boolean not null default false,  -- suspensión manual del dueño
  nota_interna text,
  updated_at timestamptz not null default now()
);

create table public.pagos_suscripcion (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  monto integer not null,                     -- COP
  periodo_desde date not null,
  periodo_hasta date not null,
  proveedor text not null check (proveedor in ('wompi', 'mercadopago', 'manual', 'cortesia')),
  referencia text unique,
  estado text not null default 'aprobado' check (estado in ('pendiente', 'aprobado', 'rechazado', 'anulado')),
  registrado_por uuid references auth.users (id),
  created_at timestamptz not null default now()
);
create index on public.pagos_suscripcion (empresa_id, created_at desc);

-- Bitácora de acciones sensibles (cambios de rol, suspensiones, pagos)
create table public.auditoria (
  id bigint generated always as identity primary key,
  empresa_id uuid references public.empresas (id) on delete cascade,
  usuario_id uuid,
  accion text not null,
  detalle jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.auditoria (empresa_id, created_at desc);

-- =====================================================================
-- Funciones auxiliares (security definer para no recursar en RLS)
-- =====================================================================
create or replace function public.es_plataforma_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from plataforma_admins where user_id = auth.uid());
$$;

create or replace function public.mi_empresa()
returns uuid language sql stable security definer set search_path = public as $$
  select empresa_id from perfiles where id = auth.uid() and activo;
$$;

create or replace function public.mi_rol()
returns public.rol_usuario language sql stable security definer set search_path = public as $$
  select rol from perfiles where id = auth.uid() and activo;
$$;

create or replace function public.mi_sede()
returns uuid language sql stable security definer set search_path = public as $$
  select sede_id from perfiles where id = auth.uid() and activo;
$$;

-- Estado de la mensualidad calculado con la fecha de Colombia
create or replace function public.estado_de_suscripcion(p_empresa uuid)
returns public.estado_suscripcion language sql stable security definer set search_path = public as $$
  select case
    when s.empresa_id is null then 'solo_lectura'::estado_suscripcion
    when s.suspendida then 'suspendida'
    when hoy <= s.pagado_hasta - s.dias_aviso then 'activa'
    when hoy <= s.pagado_hasta then 'por_vencer'
    when hoy <= s.pagado_hasta + s.dias_gracia then 'gracia'
    else 'solo_lectura'
  end
  from (select (now() at time zone 'America/Bogota')::date as hoy) d
  left join suscripciones s on s.empresa_id = p_empresa;
$$;

create or replace function public.puede_escribir(p_empresa uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.estado_de_suscripcion(p_empresa) in ('activa', 'por_vencer', 'gracia');
$$;

-- Resumen para la interfaz (una sola llamada)
create or replace function public.mi_suscripcion()
returns table (estado public.estado_suscripcion, pagado_hasta date, dias_restantes integer,
               fin_gracia date, plan_id text, plan_nombre text, precio_mensual integer)
language sql stable security definer set search_path = public as $$
  select public.estado_de_suscripcion(s.empresa_id),
         s.pagado_hasta,
         (s.pagado_hasta - (now() at time zone 'America/Bogota')::date)::integer,
         s.pagado_hasta + s.dias_gracia,
         p.id, p.nombre, p.precio_mensual
  from suscripciones s join planes p on p.id = s.plan_id
  where s.empresa_id = public.mi_empresa();
$$;

-- =====================================================================
-- Protecciones de integridad
-- =====================================================================
-- Nadie se sube de rol ni se cambia de empresa a sí mismo; solo un superadmin
-- crea otro superadmin.
create or replace function public.proteger_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.es_plataforma_admin() then
    return new;  -- service role / dueño de la plataforma
  end if;
  if tg_op = 'UPDATE' then
    if new.empresa_id <> old.empresa_id then
      raise exception 'No se puede cambiar la empresa de un usuario';
    end if;
    if new.id = auth.uid() and (new.rol <> old.rol or new.activo <> old.activo) then
      raise exception 'No puedes cambiar tu propio rol ni desactivarte';
    end if;
  end if;
  if new.rol = 'superadmin' and public.mi_rol() <> 'superadmin' then
    raise exception 'Solo un superadministrador puede asignar ese rol';
  end if;
  return new;
end $$;
create trigger trg_proteger_perfil before insert or update on public.perfiles
  for each row execute function public.proteger_perfil();

-- La sede de un perfil debe ser de su misma empresa
create or replace function public.validar_sede_perfil()
returns trigger language plpgsql as $$
begin
  if new.sede_id is not null and not exists (
    select 1 from public.sedes where id = new.sede_id and empresa_id = new.empresa_id) then
    raise exception 'La sede no pertenece a la empresa';
  end if;
  return new;
end $$;
create trigger trg_validar_sede_perfil before insert or update on public.perfiles
  for each row execute function public.validar_sede_perfil();

-- Límite de sedes según el plan
create or replace function public.validar_limite_sedes()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_max integer; v_n integer;
begin
  select p.max_sedes into v_max from suscripciones s join planes p on p.id = s.plan_id
   where s.empresa_id = new.empresa_id;
  select count(*) into v_n from sedes where empresa_id = new.empresa_id and activa;
  if v_max is not null and v_n >= v_max then
    raise exception 'Tu plan permite % sede(s). Mejora el plan para agregar más.', v_max;
  end if;
  return new;
end $$;
create trigger trg_limite_sedes before insert on public.sedes
  for each row execute function public.validar_limite_sedes();

-- Registrar un pago extiende la suscripción (idempotente por referencia)
create or replace function public.registrar_pago_suscripcion(
  p_empresa uuid, p_monto integer, p_meses integer, p_proveedor text, p_referencia text)
returns date language plpgsql security definer set search_path = public as $$
declare v_desde date; v_hasta date; v_hoy date := (now() at time zone 'America/Bogota')::date;
begin
  if auth.uid() is not null and not public.es_plataforma_admin() then
    raise exception 'No autorizado';
  end if;
  if p_referencia is not null and exists (select 1 from pagos_suscripcion where referencia = p_referencia) then
    select pagado_hasta into v_hasta from suscripciones where empresa_id = p_empresa;
    return v_hasta;  -- ya procesado (webhook repetido)
  end if;
  select greatest(pagado_hasta, v_hoy - 1) + 1 into v_desde
    from suscripciones where empresa_id = p_empresa for update;
  if v_desde is null then raise exception 'La empresa no tiene suscripción'; end if;
  v_hasta := (v_desde + make_interval(months => p_meses))::date - 1;
  update suscripciones set pagado_hasta = v_hasta, updated_at = now() where empresa_id = p_empresa;
  insert into pagos_suscripcion (empresa_id, monto, periodo_desde, periodo_hasta, proveedor, referencia, registrado_por)
    values (p_empresa, p_monto, v_desde, v_hasta, p_proveedor, p_referencia, auth.uid());
  insert into auditoria (empresa_id, usuario_id, accion, detalle)
    values (p_empresa, auth.uid(), 'pago_suscripcion',
            jsonb_build_object('monto', p_monto, 'meses', p_meses, 'proveedor', p_proveedor, 'hasta', v_hasta));
  return v_hasta;
end $$;

-- Días de cortesía o suspensión manual (solo dueño de la plataforma)
create or replace function public.ajustar_suscripcion(p_empresa uuid, p_dias_extra integer, p_suspendida boolean, p_nota text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.es_plataforma_admin() then
    raise exception 'No autorizado';
  end if;
  update suscripciones
     set pagado_hasta = pagado_hasta + coalesce(p_dias_extra, 0),
         suspendida = coalesce(p_suspendida, suspendida),
         nota_interna = coalesce(p_nota, nota_interna),
         updated_at = now()
   where empresa_id = p_empresa;
  insert into auditoria (empresa_id, usuario_id, accion, detalle)
    values (p_empresa, auth.uid(), 'ajuste_suscripcion',
            jsonb_build_object('dias_extra', p_dias_extra, 'suspendida', p_suspendida, 'nota', p_nota));
end $$;

-- =====================================================================
-- RLS
-- =====================================================================
alter table public.plataforma_admins enable row level security;
alter table public.planes enable row level security;
alter table public.empresas enable row level security;
alter table public.sedes enable row level security;
alter table public.perfiles enable row level security;
alter table public.suscripciones enable row level security;
alter table public.pagos_suscripcion enable row level security;
alter table public.auditoria enable row level security;

create policy "ver propio registro" on public.plataforma_admins for select using (user_id = auth.uid());

create policy "planes visibles" on public.planes for select to authenticated using (activo or public.es_plataforma_admin());
create policy "planes los gestiona la plataforma" on public.planes for all
  using (public.es_plataforma_admin()) with check (public.es_plataforma_admin());

create policy "ver mi empresa" on public.empresas for select
  using (id = public.mi_empresa() or public.es_plataforma_admin());
create policy "superadmin edita su empresa" on public.empresas for update
  using (id = public.mi_empresa() and public.mi_rol() = 'superadmin' and public.puede_escribir(id))
  with check (id = public.mi_empresa());
create policy "plataforma gestiona empresas" on public.empresas for all
  using (public.es_plataforma_admin()) with check (public.es_plataforma_admin());

create policy "ver sedes de mi empresa" on public.sedes for select
  using (empresa_id = public.mi_empresa() or public.es_plataforma_admin());
create policy "superadmin gestiona sedes" on public.sedes for insert
  with check (empresa_id = public.mi_empresa() and public.mi_rol() = 'superadmin' and public.puede_escribir(empresa_id));
create policy "superadmin edita sedes" on public.sedes for update
  using (empresa_id = public.mi_empresa() and public.mi_rol() = 'superadmin' and public.puede_escribir(empresa_id))
  with check (empresa_id = public.mi_empresa());

create policy "ver equipo de mi empresa" on public.perfiles for select
  using (empresa_id = public.mi_empresa() or id = auth.uid() or public.es_plataforma_admin());
create policy "superadmin gestiona equipo" on public.perfiles for insert
  with check (empresa_id = public.mi_empresa() and public.mi_rol() = 'superadmin' and public.puede_escribir(empresa_id));
create policy "superadmin edita equipo" on public.perfiles for update
  using (empresa_id = public.mi_empresa() and public.mi_rol() = 'superadmin' and public.puede_escribir(empresa_id))
  with check (empresa_id = public.mi_empresa());
create policy "admin edita asesores de su sede" on public.perfiles for update
  using (empresa_id = public.mi_empresa() and public.mi_rol() = 'admin' and rol = 'asesor'
         and sede_id = public.mi_sede() and public.puede_escribir(empresa_id))
  with check (empresa_id = public.mi_empresa() and rol = 'asesor' and sede_id = public.mi_sede());

create policy "ver suscripción (superadmin y contador)" on public.suscripciones for select
  using ((empresa_id = public.mi_empresa() and public.mi_rol() in ('superadmin', 'contador')) or public.es_plataforma_admin());
create policy "plataforma gestiona suscripciones" on public.suscripciones for all
  using (public.es_plataforma_admin()) with check (public.es_plataforma_admin());

create policy "ver pagos (superadmin y contador)" on public.pagos_suscripcion for select
  using ((empresa_id = public.mi_empresa() and public.mi_rol() in ('superadmin', 'contador')) or public.es_plataforma_admin());

create policy "ver auditoría (superadmin)" on public.auditoria for select
  using ((empresa_id = public.mi_empresa() and public.mi_rol() = 'superadmin') or public.es_plataforma_admin());

-- Permisos de ejecución
revoke execute on function public.registrar_pago_suscripcion(uuid, integer, integer, text, text) from public, anon;
revoke execute on function public.ajustar_suscripcion(uuid, integer, boolean, text) from public, anon;
grant execute on function public.registrar_pago_suscripcion(uuid, integer, integer, text, text) to authenticated, service_role;
grant execute on function public.ajustar_suscripcion(uuid, integer, boolean, text) to authenticated, service_role;

-- Límite de usuarios activos según el plan
create or replace function public.validar_limite_usuarios()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_max integer; v_n integer;
begin
  if not new.activo or (tg_op = 'UPDATE' and old.activo) then return new; end if;
  select p.max_usuarios into v_max from suscripciones s join planes p on p.id = s.plan_id
   where s.empresa_id = new.empresa_id;
  select count(*) into v_n from perfiles where empresa_id = new.empresa_id and activo and id <> new.id;
  if v_max is not null and v_n >= v_max then
    raise exception 'Tu plan permite % usuario(s) activos. Mejora el plan para agregar más.', v_max;
  end if;
  return new;
end $$;
create trigger trg_limite_usuarios before insert or update on public.perfiles
  for each row execute function public.validar_limite_usuarios();
