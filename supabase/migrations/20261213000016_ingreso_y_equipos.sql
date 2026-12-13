-- Ingreso por rol (código por correo o app autenticadora) y equipos autorizados.
-- Las asesoras solo entran desde equipos aprobados de su sede (o con permiso de un día).
-- Superadmin, admin y contador entran desde cualquier equipo; cada equipo nuevo queda registrado y se avisa.

-- ---------- Equipos ----------
create table if not exists public.dispositivos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  sede_id uuid references public.sedes (id) on delete set null,
  token_hash text not null unique,              -- sha256 de la llave guardada en el navegador
  codigo text not null,                         -- código corto para reconocerlo (ej. K7Q-4M2)
  nombre text,                                  -- "Caja Sede Centro"
  tipo text not null default 'tienda' check (tipo in ('tienda', 'personal')),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobado', 'revocado')),
  navegador text,
  solicitado_por uuid references public.perfiles (id) on delete set null,
  aprobado_por uuid references public.perfiles (id) on delete set null,
  aprobado_at timestamptz,
  ultimo_uso timestamptz,
  ultimo_usuario uuid references public.perfiles (id) on delete set null,
  visto boolean not null default false,         -- la superadmin ya vio el aviso
  created_at timestamptz not null default now()
);
create index if not exists dispositivos_empresa on public.dispositivos (empresa_id, estado);

create table if not exists public.permisos_equipo (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  dispositivo_id uuid not null references public.dispositivos (id) on delete cascade,
  perfil_id uuid not null references public.perfiles (id) on delete cascade,
  hasta timestamptz not null,
  otorgado_por uuid references public.perfiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- Horario opcional para que las asesoras ingresen (hora de Bogotá)
alter table public.empresas
  add column if not exists acceso_asesores_desde time,
  add column if not exists acceso_asesores_hasta time;

alter table public.dispositivos enable row level security;
alter table public.permisos_equipo enable row level security;
drop policy if exists "ver equipos" on public.dispositivos;
create policy "ver equipos" on public.dispositivos for select
  using ((empresa_id = public.mi_empresa() and public.mi_rol() in ('superadmin', 'admin')) or public.es_plataforma_admin());
drop policy if exists "ver permisos de equipo" on public.permisos_equipo;
create policy "ver permisos de equipo" on public.permisos_equipo for select
  using ((empresa_id = public.mi_empresa() and public.mi_rol() in ('superadmin', 'admin')) or public.es_plataforma_admin());

-- Código corto legible a partir del hash
create or replace function public.codigo_equipo(p_hash text)
returns text language sql immutable as $$
  select upper(substr(translate(p_hash, '01lo', 'abcd'), 1, 3) || '-' || substr(translate(p_hash, '01lo', 'abcd'), 4, 3));
$$;

-- ¿Puede la persona actual usar este equipo? Registra el equipo si es nuevo.
-- Devuelve: ok | pendiente | revocado | fuera_de_horario
create or replace function public.verificar_equipo(p_token_hash text, p_navegador text)
returns table (estado text, codigo text, dispositivo_id uuid)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_perfil perfiles%rowtype; d dispositivos%rowtype; e empresas%rowtype;
  v_hora time := (now() at time zone 'America/Bogota')::time;
begin
  select * into v_perfil from perfiles where id = auth.uid() and activo;
  if not found then raise exception 'Sin perfil activo'; end if;
  if p_token_hash !~ '^[0-9a-f]{64}$' then raise exception 'Llave de equipo no válida'; end if;
  select * into e from empresas where id = v_perfil.empresa_id;

  select * into d from dispositivos where token_hash = p_token_hash and empresa_id = v_perfil.empresa_id;
  if not found then
    insert into dispositivos (empresa_id, sede_id, token_hash, codigo, tipo, estado, navegador, solicitado_por, ultimo_uso, ultimo_usuario, visto)
    values (v_perfil.empresa_id, v_perfil.sede_id, p_token_hash, public.codigo_equipo(p_token_hash),
            case when v_perfil.rol = 'asesor' then 'tienda' else 'personal' end,
            case when v_perfil.rol = 'asesor' then 'pendiente' else 'aprobado' end,
            left(p_navegador, 160), v_perfil.id, now(), v_perfil.id, v_perfil.rol = 'superadmin')
    returning * into d;
  else
    update dispositivos set ultimo_uso = now(), ultimo_usuario = v_perfil.id,
           navegador = coalesce(left(p_navegador, 160), navegador)
     where id = d.id;
  end if;

  codigo := d.codigo; dispositivo_id := d.id;
  if v_perfil.rol <> 'asesor' then
    estado := 'ok'; return next; return;
  end if;

  -- Asesoras: horario de la tienda (opcional)
  if e.acceso_asesores_desde is not null and e.acceso_asesores_hasta is not null
     and not (v_hora between e.acceso_asesores_desde and e.acceso_asesores_hasta) then
    estado := 'fuera_de_horario'; return next; return;
  end if;
  -- Permiso de un día para esta persona en este equipo
  if exists (select 1 from permisos_equipo where dispositivo_id = d.id and perfil_id = v_perfil.id and hasta > now()) then
    estado := 'ok'; return next; return;
  end if;
  if d.estado = 'revocado' then estado := 'revocado'; return next; return; end if;
  if d.estado = 'aprobado' and d.tipo = 'tienda' and (d.sede_id is null or v_perfil.sede_id is null or d.sede_id = v_perfil.sede_id) then
    estado := 'ok'; return next; return;
  end if;
  -- Equipo nuevo o de otra sede: queda (o vuelve a quedar) como solicitud
  if d.estado <> 'pendiente' and not (d.estado = 'aprobado' and d.tipo = 'tienda') then
    update dispositivos set estado = 'pendiente', tipo = 'tienda', solicitado_por = v_perfil.id, visto = false where id = d.id;
  else
    update dispositivos set solicitado_por = v_perfil.id where id = d.id and estado = 'pendiente';
  end if;
  estado := 'pendiente';
  return next;
end $$;
revoke execute on function public.verificar_equipo(text, text) from public, anon;
grant execute on function public.verificar_equipo(text, text) to authenticated;

-- Aprobar un equipo de la tienda con nombre y sede
create or replace function public.aprobar_equipo(p_dispositivo uuid, p_nombre text, p_sede uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_rol rol_usuario := public.mi_rol(); v_empresa uuid := public.mi_empresa();
begin
  if v_rol not in ('superadmin', 'admin') then raise exception 'Solo la administración autoriza equipos'; end if;
  if coalesce(trim(p_nombre), '') = '' then raise exception 'Ponle un nombre al equipo (ej. Caja Sede Centro)'; end if;
  if p_sede is not null and not exists (select 1 from sedes where id = p_sede and empresa_id = v_empresa) then
    raise exception 'Sede no válida';
  end if;
  -- El administrador solo autoriza equipos de su sede
  if v_rol = 'admin' and p_sede is distinct from public.mi_sede() then
    raise exception 'Solo puedes autorizar equipos de tu sede';
  end if;
  update dispositivos
     set estado = 'aprobado', tipo = 'tienda', nombre = left(trim(p_nombre), 60), sede_id = p_sede,
         aprobado_por = auth.uid(), aprobado_at = now(), visto = true
   where id = p_dispositivo and empresa_id = v_empresa;
  if not found then raise exception 'Equipo no encontrado'; end if;
  insert into auditoria (empresa_id, usuario_id, accion, detalle)
    values (v_empresa, auth.uid(), 'equipo_aprobado', jsonb_build_object('dispositivo', p_dispositivo, 'nombre', p_nombre));
end $$;

-- Quitar acceso a un equipo
create or replace function public.revocar_equipo(p_dispositivo uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_rol rol_usuario := public.mi_rol(); v_empresa uuid := public.mi_empresa();
begin
  if v_rol not in ('superadmin', 'admin') then raise exception 'Solo la administración gestiona equipos'; end if;
  update dispositivos set estado = 'revocado', visto = true
   where id = p_dispositivo and empresa_id = v_empresa
     and (v_rol = 'superadmin' or sede_id = public.mi_sede());
  if not found then raise exception 'Equipo no encontrado'; end if;
  delete from permisos_equipo where dispositivo_id = p_dispositivo;
  insert into auditoria (empresa_id, usuario_id, accion, detalle)
    values (v_empresa, auth.uid(), 'equipo_revocado', jsonb_build_object('dispositivo', p_dispositivo));
end $$;

-- Permiso de un día: la asesora que lo pidió puede usar ese equipo hasta las 11:59 p. m.
create or replace function public.permitir_equipo_hoy(p_dispositivo uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_rol rol_usuario := public.mi_rol(); v_empresa uuid := public.mi_empresa(); d dispositivos%rowtype; v_rol_sol rol_usuario;
begin
  if v_rol not in ('superadmin', 'admin') then raise exception 'Solo la administración autoriza equipos'; end if;
  select * into d from dispositivos where id = p_dispositivo and empresa_id = v_empresa;
  if not found or d.solicitado_por is null then raise exception 'No hay a quién darle el permiso'; end if;
  select rol into v_rol_sol from perfiles where id = d.solicitado_por;
  if v_rol = 'admin' and not exists (select 1 from perfiles where id = d.solicitado_por and sede_id = public.mi_sede()) then
    raise exception 'Solo puedes dar permisos a tu equipo de sede';
  end if;
  insert into permisos_equipo (empresa_id, dispositivo_id, perfil_id, hasta, otorgado_por)
    values (v_empresa, d.id, d.solicitado_por,
            ((((now() at time zone 'America/Bogota')::date + 1)::timestamp) at time zone 'America/Bogota'), auth.uid());
  update dispositivos set visto = true where id = d.id;
  insert into auditoria (empresa_id, usuario_id, accion, detalle)
    values (v_empresa, auth.uid(), 'equipo_permiso_dia', jsonb_build_object('dispositivo', d.id, 'perfil', d.solicitado_por));
end $$;

-- Marcar como vistos los avisos de equipos personales nuevos
create or replace function public.marcar_equipos_vistos()
returns void language sql security definer set search_path = public as $$
  update dispositivos set visto = true
   where empresa_id = public.mi_empresa() and public.mi_rol() = 'superadmin' and estado = 'aprobado' and not visto;
$$;

-- Horario de ingreso de las asesoras
create or replace function public.guardar_horario_asesores(p_desde time, p_hasta time)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.mi_rol() <> 'superadmin' then raise exception 'Solo la superadministradora cambia el horario'; end if;
  if (p_desde is null) <> (p_hasta is null) then raise exception 'Escribe la hora de inicio y la de fin, o deja ambas vacías'; end if;
  if p_desde is not null and p_desde >= p_hasta then raise exception 'La hora de inicio debe ser antes de la de fin'; end if;
  update empresas set acceso_asesores_desde = p_desde, acceso_asesores_hasta = p_hasta where id = public.mi_empresa();
end $$;

-- ---------- App autenticadora (Google / Microsoft Authenticator) ----------
-- Solo el servidor (llave de servicio) lee el secreto.
create table if not exists public.autenticadores (
  user_id uuid primary key references auth.users (id) on delete cascade,
  secreto text not null,
  activo boolean not null default false,
  ultimo_paso bigint not null default 0,          -- evita reutilizar el mismo código
  created_at timestamptz not null default now(),
  activado_at timestamptz
);
alter table public.autenticadores enable row level security;  -- sin políticas: nadie con sesión lo lee

-- ¿Tengo la app autenticadora activa? (sin exponer el secreto)
create or replace function public.mi_autenticador()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select activo from autenticadores where user_id = auth.uid()), false);
$$;

-- Intentos de ingreso (para frenar a quien prueba códigos)
create table if not exists public.intentos_ingreso (
  id bigint generated always as identity primary key,
  correo text not null,
  metodo text not null,
  exito boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists intentos_ingreso_correo on public.intentos_ingreso (correo, created_at desc);
alter table public.intentos_ingreso enable row level security;

-- Usuario por correo (solo servidor)
create or replace function public.usuario_por_correo(p_correo text)
returns uuid language sql stable security definer set search_path = public, auth as $$
  select id from auth.users where lower(email) = lower(trim(p_correo)) limit 1;
$$;
revoke execute on function public.usuario_por_correo(text) from public, anon, authenticated;
grant execute on function public.usuario_por_correo(text) to service_role;
