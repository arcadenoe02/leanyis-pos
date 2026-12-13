-- Cambio de plan desde Mensualidad.
-- Subir de plan: inmediato, se cobra la diferencia por los días que quedan del periodo pagado (prorrateo).
-- Bajar de plan: sin prorrateo; queda programado y empieza en la próxima renovación.

-- ---------- Planes: descripción y características para mostrarlos al cliente ----------
alter table public.planes
  add column if not exists descripcion text,
  add column if not exists caracteristicas text[] not null default '{}',
  add column if not exists destacado boolean not null default false;

update public.planes set
  descripcion = 'Para la joyería que empieza: una sede y todo lo necesario para vender.',
  caracteristicas = array['Vender, separe y caja', 'Inventario con código QR', 'Clientes y puntos de fidelización', 'Turnos y horas extra']
where id = 'esencial' and descripcion is null;
update public.planes set
  descripcion = 'Para crecer con dos sedes y vender también en línea.',
  caracteristicas = array['Todo lo del plan Esencial', 'Pagos en línea con Wompi', 'Taller y "Tu diseño"', 'Recordatorios por WhatsApp'],
  destacado = true
where id = 'joyeria' and descripcion is null;
update public.planes set
  descripcion = 'Para cadenas con varias sedes y un equipo grande.',
  caracteristicas = array['Todo lo del plan Joyería', 'Ideal para cadenas y franquicias']
where id = 'cadena' and descripcion is null;

-- ---------- Bajada programada ----------
alter table public.suscripciones
  add column if not exists plan_siguiente text references public.planes (id);

-- ---------- Historial de cambios ----------
create table if not exists public.cambios_plan (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  plan_anterior text not null references public.planes (id),
  plan_nuevo text not null references public.planes (id),
  tipo text not null check (tipo in ('subida', 'bajada', 'bajada_cancelada', 'bajada_aplicada')),
  monto integer not null default 0,
  efectivo_desde date not null,
  referencia text unique,
  registrado_por uuid references auth.users (id),
  created_at timestamptz not null default now()
);
create index if not exists cambios_plan_empresa on public.cambios_plan (empresa_id, created_at desc);
alter table public.cambios_plan enable row level security;
drop policy if exists "ver cambios de plan" on public.cambios_plan;
create policy "ver cambios de plan" on public.cambios_plan for select
  using ((empresa_id = public.mi_empresa() and public.mi_rol() in ('superadmin', 'admin', 'contador')) or public.es_plataforma_admin());

-- ---------- Cotización ----------
-- tipo: actual | subida | bajada ; inmediato: si se aplica ya ; motivo: por qué no se puede (o null)
create or replace function public.cotizar_plan_empresa(p_empresa uuid, p_plan text)
returns table (plan_id text, tipo text, precio_actual integer, precio_nuevo integer, dias_restantes integer,
               monto integer, inmediato boolean, efectivo_desde date, motivo text)
language plpgsql stable security definer set search_path = public as $$
declare
  v_hoy date := (now() at time zone 'America/Bogota')::date;
  s suscripciones%rowtype; pa planes%rowtype; pn planes%rowtype;
  v_demo boolean; v_sedes integer; v_usuarios integer; v_dias integer;
begin
  select * into s from suscripciones where empresa_id = p_empresa;
  if not found then raise exception 'La empresa no tiene suscripción'; end if;
  select * into pa from planes where id = s.plan_id;
  select * into pn from planes where id = p_plan;
  if not found then raise exception 'Plan desconocido'; end if;
  select coalesce(es_demo, false) into v_demo from empresas where id = p_empresa;

  plan_id := pn.id;
  precio_actual := coalesce(s.precio_mensual_personalizado, pa.precio_mensual);
  precio_nuevo := pn.precio_mensual;
  v_dias := greatest(0, s.pagado_hasta - v_hoy + 1);
  dias_restantes := v_dias;
  monto := 0;
  motivo := null;

  if pn.id = s.plan_id then
    tipo := 'actual'; inmediato := true; efectivo_desde := v_hoy;
    return next; return;
  end if;

  if not pn.activo then motivo := 'Este plan ya no está disponible.'; end if;
  select count(*) into v_sedes from sedes where empresa_id = p_empresa and activa;
  select count(*) into v_usuarios from perfiles where empresa_id = p_empresa and activo;
  if motivo is null and v_sedes > pn.max_sedes then
    motivo := format('Tienes %s sedes activas y este plan permite %s.', v_sedes, pn.max_sedes);
  end if;
  if motivo is null and v_usuarios > pn.max_usuarios then
    motivo := format('Tienes %s usuarios activos y este plan permite %s.', v_usuarios, pn.max_usuarios);
  end if;

  if pn.precio_mensual > precio_actual then
    tipo := 'subida';
    -- Con precio especial, un plan "menor" puede costar más: no conviene.
    if motivo is null and pn.orden < pa.orden then
      motivo := 'Con tu precio especial este plan te saldría más caro. Escríbenos y lo revisamos.';
    end if;
    inmediato := true; efectivo_desde := v_hoy;
    if not v_demo then
      -- diferencia diaria × días que quedan, redondeada hacia arriba a centenas
      monto := (ceil((pn.precio_mensual - precio_actual) * v_dias / 30.0 / 100.0) * 100)::integer;
    end if;
  else
    tipo := 'bajada';
    -- Sin prorrateo: empieza al terminar el periodo pagado (ya, si está vencida o es la demo)
    inmediato := v_demo or s.pagado_hasta < v_hoy;
    efectivo_desde := case when inmediato then v_hoy else s.pagado_hasta + 1 end;
  end if;
  return next;
end $$;
revoke execute on function public.cotizar_plan_empresa(uuid, text) from public, anon, authenticated;
grant execute on function public.cotizar_plan_empresa(uuid, text) to service_role;

-- Opciones para la pantalla de Mensualidad (todas las del cliente)
create or replace function public.opciones_de_plan()
returns table (plan_id text, tipo text, precio_actual integer, precio_nuevo integer, dias_restantes integer,
               monto integer, inmediato boolean, efectivo_desde date, motivo text)
language sql stable security definer set search_path = public as $$
  select c.*
  from planes p
  cross join lateral public.cotizar_plan_empresa(public.mi_empresa(), p.id) c
  where public.mi_empresa() is not null
    and (p.activo or p.id = (select plan_id from suscripciones where empresa_id = public.mi_empresa()))
  order by p.orden;
$$;
grant execute on function public.opciones_de_plan() to authenticated;

-- ---------- Aplicar ----------
create or replace function public.aplicar_plan(p_empresa uuid, p_plan text, p_tipo text, p_monto integer, p_referencia text)
returns void language plpgsql security definer set search_path = public as $$
declare v_anterior text; v_hoy date := (now() at time zone 'America/Bogota')::date;
begin
  select plan_id into v_anterior from suscripciones where empresa_id = p_empresa for update;
  update suscripciones
     set plan_id = p_plan, plan_siguiente = null, precio_mensual_personalizado = null, updated_at = now()
   where empresa_id = p_empresa;
  insert into cambios_plan (empresa_id, plan_anterior, plan_nuevo, tipo, monto, efectivo_desde, referencia, registrado_por)
    values (p_empresa, v_anterior, p_plan, p_tipo, coalesce(p_monto, 0), v_hoy, p_referencia, auth.uid());
  insert into auditoria (empresa_id, usuario_id, accion, detalle)
    values (p_empresa, auth.uid(), 'cambio_plan', jsonb_build_object('de', v_anterior, 'a', p_plan, 'tipo', p_tipo, 'monto', p_monto));
end $$;
revoke execute on function public.aplicar_plan(uuid, text, text, integer, text) from public, anon, authenticated;

-- La superadministradora cambia el plan (sin cobro: bajadas, demo o subidas sin días por cobrar)
create or replace function public.cambiar_plan(p_plan text)
returns text language plpgsql security definer set search_path = public as $$
declare c record; v_empresa uuid := public.mi_empresa(); v_anterior text;
begin
  if v_empresa is null or public.mi_rol() <> 'superadmin' then
    raise exception 'Solo la superadministradora puede cambiar el plan';
  end if;
  select * into c from public.cotizar_plan_empresa(v_empresa, p_plan);
  if c.tipo = 'actual' then return 'actual'; end if;
  if c.motivo is not null then raise exception '%', c.motivo; end if;
  if c.tipo = 'subida' and c.monto > 0 then raise exception 'Este cambio requiere pagar la diferencia'; end if;

  if c.inmediato then
    perform public.aplicar_plan(v_empresa, p_plan, c.tipo, 0, null);
    return 'aplicado';
  end if;
  select plan_id into v_anterior from suscripciones where empresa_id = v_empresa;
  update suscripciones set plan_siguiente = p_plan, updated_at = now() where empresa_id = v_empresa;
  insert into cambios_plan (empresa_id, plan_anterior, plan_nuevo, tipo, efectivo_desde, registrado_por)
    values (v_empresa, v_anterior, p_plan, 'bajada', c.efectivo_desde, auth.uid());
  return 'programado';
end $$;
revoke execute on function public.cambiar_plan(text) from public, anon;
grant execute on function public.cambiar_plan(text) to authenticated;

create or replace function public.cancelar_cambio_plan()
returns void language plpgsql security definer set search_path = public as $$
declare v_empresa uuid := public.mi_empresa(); s suscripciones%rowtype;
begin
  if v_empresa is null or public.mi_rol() <> 'superadmin' then
    raise exception 'Solo la superadministradora puede cambiar el plan';
  end if;
  select * into s from suscripciones where empresa_id = v_empresa for update;
  if s.plan_siguiente is null then return; end if;
  update suscripciones set plan_siguiente = null, updated_at = now() where empresa_id = v_empresa;
  insert into cambios_plan (empresa_id, plan_anterior, plan_nuevo, tipo, efectivo_desde, registrado_por)
    values (v_empresa, s.plan_id, s.plan_siguiente, 'bajada_cancelada', (now() at time zone 'America/Bogota')::date, auth.uid());
end $$;
revoke execute on function public.cancelar_cambio_plan() from public, anon;
grant execute on function public.cancelar_cambio_plan() to authenticated;

-- Subida pagada con Wompi (lo llama el webhook con la llave de servicio). Idempotente por referencia.
create or replace function public.registrar_subida_plan(p_empresa uuid, p_plan text, p_monto integer, p_referencia text)
returns text language plpgsql security definer set search_path = public as $$
declare c record; v_hoy date := (now() at time zone 'America/Bogota')::date; v_hasta date;
begin
  if auth.uid() is not null and not public.es_plataforma_admin() then raise exception 'No autorizado'; end if;
  if exists (select 1 from cambios_plan where referencia = p_referencia) then return 'repetido'; end if;
  select * into c from public.cotizar_plan_empresa(p_empresa, p_plan);
  if c.tipo = 'actual' then return 'actual'; end if;
  if c.tipo <> 'subida' then raise exception 'No es una subida de plan'; end if;
  if p_monto < c.monto then raise exception 'Monto insuficiente: % de %', p_monto, c.monto; end if;
  perform public.aplicar_plan(p_empresa, p_plan, 'subida', p_monto, p_referencia);
  select pagado_hasta into v_hasta from suscripciones where empresa_id = p_empresa;
  if p_monto > 0 then
    insert into pagos_suscripcion (empresa_id, monto, periodo_desde, periodo_hasta, proveedor, referencia, registrado_por)
      values (p_empresa, p_monto, v_hoy, greatest(v_hasta, v_hoy), 'wompi', p_referencia, auth.uid());
  end if;
  return 'aplicado';
end $$;
revoke execute on function public.registrar_subida_plan(uuid, text, integer, text) from public, anon, authenticated;
grant execute on function public.registrar_subida_plan(uuid, text, integer, text) to service_role;

-- ---------- La renovación aplica la bajada programada ----------
create or replace function public.registrar_pago_suscripcion(
  p_empresa uuid, p_monto integer, p_meses integer, p_proveedor text, p_referencia text)
returns date language plpgsql security definer set search_path = public as $$
declare v_desde date; v_hasta date; v_hoy date := (now() at time zone 'America/Bogota')::date; v_siguiente text;
begin
  if auth.uid() is not null and not public.es_plataforma_admin() then
    raise exception 'No autorizado';
  end if;
  if p_referencia is not null and exists (select 1 from pagos_suscripcion where referencia = p_referencia) then
    select pagado_hasta into v_hasta from suscripciones where empresa_id = p_empresa;
    return v_hasta;  -- ya procesado (webhook repetido)
  end if;
  select greatest(pagado_hasta, v_hoy - 1) + 1, plan_siguiente into v_desde, v_siguiente
    from suscripciones where empresa_id = p_empresa for update;
  if v_desde is null then raise exception 'La empresa no tiene suscripción'; end if;
  if v_siguiente is not null then
    perform public.aplicar_plan(p_empresa, v_siguiente, 'bajada_aplicada', 0, null);
  end if;
  v_hasta := (v_desde + make_interval(months => p_meses))::date - 1;
  update suscripciones set pagado_hasta = v_hasta, updated_at = now() where empresa_id = p_empresa;
  insert into pagos_suscripcion (empresa_id, monto, periodo_desde, periodo_hasta, proveedor, referencia, registrado_por)
    values (p_empresa, p_monto, v_desde, v_hasta, p_proveedor, p_referencia, auth.uid());
  insert into auditoria (empresa_id, usuario_id, accion, detalle)
    values (p_empresa, auth.uid(), 'pago_suscripcion',
            jsonb_build_object('monto', p_monto, 'meses', p_meses, 'proveedor', p_proveedor, 'hasta', v_hasta));
  return v_hasta;
end $$;

-- La próxima renovación se cobra al precio del plan programado
create or replace function public.precio_de_suscripcion(p_empresa uuid)
returns table (mensual integer, anual integer)
language sql stable security definer set search_path = public as $$
  select case when s.plan_siguiente is not null then ps.precio_mensual
              else coalesce(s.precio_mensual_personalizado, p.precio_mensual) end,
         case when s.plan_siguiente is not null then ps.precio_anual
              when s.precio_mensual_personalizado is null then p.precio_anual end
  from suscripciones s
  join planes p on p.id = s.plan_id
  left join planes ps on ps.id = s.plan_siguiente
  where s.empresa_id = p_empresa
    and (auth.uid() is null or p_empresa = public.mi_empresa() or public.es_plataforma_admin());
$$;

-- Resumen para la interfaz, ahora con el plan programado y si es la demo
drop function if exists public.mi_suscripcion();
create function public.mi_suscripcion()
returns table (estado public.estado_suscripcion, pagado_hasta date, dias_restantes integer,
               fin_gracia date, plan_id text, plan_nombre text, precio_mensual integer,
               plan_siguiente text, plan_siguiente_nombre text, es_demo boolean)
language sql stable security definer set search_path = public as $$
  select public.estado_de_suscripcion(s.empresa_id),
         s.pagado_hasta,
         (s.pagado_hasta - (now() at time zone 'America/Bogota')::date)::integer,
         s.pagado_hasta + s.dias_gracia,
         p.id, p.nombre, coalesce(s.precio_mensual_personalizado, p.precio_mensual),
         s.plan_siguiente, ps.nombre, e.es_demo
  from suscripciones s
  join planes p on p.id = s.plan_id
  join empresas e on e.id = s.empresa_id
  left join planes ps on ps.id = s.plan_siguiente
  where s.empresa_id = public.mi_empresa();
$$;
grant execute on function public.mi_suscripcion() to authenticated;
