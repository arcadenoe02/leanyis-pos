-- Pago de la mensualidad con llave Bre-B (sin pasarela): la joyería transfiere a la llave de la plataforma,
-- reporta el pago con referencia y comprobante, y el dueño de la plataforma lo aprueba.

-- ---------- Datos de cobro de la plataforma (una sola fila) ----------
create table if not exists public.config_plataforma (
  id integer primary key default 1 check (id = 1),
  llave_breb text,
  titular text,
  instrucciones text,
  updated_at timestamptz not null default now()
);
insert into public.config_plataforma (id) values (1) on conflict (id) do nothing;
alter table public.config_plataforma enable row level security;
drop policy if exists "todos ven los datos de cobro" on public.config_plataforma;
create policy "todos ven los datos de cobro" on public.config_plataforma for select to authenticated using (true);
drop policy if exists "la plataforma edita los datos de cobro" on public.config_plataforma;
create policy "la plataforma edita los datos de cobro" on public.config_plataforma for update
  using (public.es_plataforma_admin()) with check (public.es_plataforma_admin());

-- ---------- Nuevo medio: llave ----------
alter table public.pagos_suscripcion drop constraint if exists pagos_suscripcion_proveedor_check;
alter table public.pagos_suscripcion add constraint pagos_suscripcion_proveedor_check
  check (proveedor in ('wompi', 'mercadopago', 'manual', 'cortesia', 'llave'));

-- ---------- Pagos reportados ----------
create table if not exists public.reportes_pago (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  tipo text not null check (tipo in ('mensualidad', 'subida')),
  meses integer not null default 1 check (meses in (1, 12)),
  plan_id text references public.planes (id),
  monto integer not null check (monto > 0),
  referencia text,
  comprobante text,                                   -- ruta en el bucket privado "comprobantes"
  estado text not null default 'en_revision' check (estado in ('en_revision', 'aprobado', 'rechazado')),
  nota text,                                          -- motivo del rechazo
  reportado_por uuid references auth.users (id),
  revisado_por uuid references auth.users (id),
  revisado_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists reportes_pago_estado on public.reportes_pago (estado, created_at desc);
alter table public.reportes_pago enable row level security;
drop policy if exists "ver reportes de pago" on public.reportes_pago;
create policy "ver reportes de pago" on public.reportes_pago for select
  using ((empresa_id = public.mi_empresa() and public.mi_rol() in ('superadmin', 'admin', 'contador')) or public.es_plataforma_admin());

-- La superadministradora reporta que ya pagó. El monto lo calcula la base de datos.
create or replace function public.reportar_pago(p_tipo text, p_meses integer, p_plan text, p_referencia text, p_comprobante text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_empresa uuid := public.mi_empresa(); v_monto integer; v_id uuid;
  pr record; c record;
begin
  if v_empresa is null or public.mi_rol() <> 'superadmin' then raise exception 'Solo la superadministradora reporta pagos'; end if;
  if coalesce(trim(p_referencia), '') = '' and coalesce(p_comprobante, '') = '' then
    raise exception 'Escribe la referencia de la transferencia o sube el comprobante';
  end if;
  if p_comprobante is not null and p_comprobante <> '' and p_comprobante not like v_empresa::text || '/%' then
    raise exception 'Comprobante no válido';
  end if;
  if (select count(*) from reportes_pago where empresa_id = v_empresa and estado = 'en_revision') >= 3 then
    raise exception 'Ya tienes pagos en revisión. Espera a que los aprueben.';
  end if;

  if p_tipo = 'mensualidad' then
    select * into pr from public.precio_de_suscripcion(v_empresa);
    if p_meses = 12 then
      if pr.anual is null then raise exception 'Tu plan no tiene pago anual'; end if;
      v_monto := pr.anual;
    else
      p_meses := 1; v_monto := pr.mensual;
    end if;
    p_plan := null;
  elsif p_tipo = 'subida' then
    select * into c from public.cotizar_plan_empresa(v_empresa, p_plan);
    if c.tipo <> 'subida' or c.motivo is not null or c.monto <= 0 then raise exception 'Este cambio de plan no requiere pago'; end if;
    v_monto := c.monto; p_meses := 1;
  else
    raise exception 'Tipo de pago no válido';
  end if;

  insert into reportes_pago (empresa_id, tipo, meses, plan_id, monto, referencia, comprobante, reportado_por)
  values (v_empresa, p_tipo, p_meses, p_plan, v_monto, nullif(left(trim(p_referencia), 80), ''), nullif(p_comprobante, ''), auth.uid())
  returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.reportar_pago(text, integer, text, text, text) from public, anon;
grant execute on function public.reportar_pago(text, integer, text, text, text) to authenticated;

-- El dueño de la plataforma aprueba: se extiende la mensualidad o se sube el plan.
create or replace function public.aprobar_reporte_pago(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r reportes_pago%rowtype;
begin
  if not public.es_plataforma_admin() then raise exception 'No autorizado'; end if;
  select * into r from reportes_pago where id = p_id for update;
  if not found then raise exception 'Pago no encontrado'; end if;
  if r.estado <> 'en_revision' then raise exception 'Este pago ya fue revisado'; end if;
  if r.tipo = 'mensualidad' then
    perform public.registrar_pago_suscripcion(r.empresa_id, r.monto, r.meses, 'llave', 'llave:' || r.id);
  else
    perform public.registrar_subida_plan(r.empresa_id, r.plan_id, r.monto, 'llave:' || r.id);
  end if;
  update reportes_pago set estado = 'aprobado', revisado_por = auth.uid(), revisado_at = now() where id = p_id;
end $$;

create or replace function public.rechazar_reporte_pago(p_id uuid, p_nota text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.es_plataforma_admin() then raise exception 'No autorizado'; end if;
  update reportes_pago set estado = 'rechazado', nota = nullif(left(trim(p_nota), 200), ''), revisado_por = auth.uid(), revisado_at = now()
   where id = p_id and estado = 'en_revision';
  if not found then raise exception 'Este pago ya fue revisado'; end if;
end $$;

-- registrar_subida_plan inserta en pagos_suscripcion con proveedor 'wompi': con llave debe decir 'llave'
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
      values (p_empresa, p_monto, v_hoy, greatest(v_hasta, v_hoy),
              case when p_referencia like 'llave:%' then 'llave' else 'wompi' end, p_referencia, auth.uid());
  end if;
  return 'aplicado';
end $$;
revoke execute on function public.registrar_subida_plan(uuid, text, integer, text) from public, anon, authenticated;
grant execute on function public.registrar_subida_plan(uuid, text, integer, text) to service_role;

-- Comprobantes: bucket privado (solo existe en Supabase; en la base de pruebas local se omite)
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('comprobantes', 'comprobantes', false, 4194304, array['image/webp', 'image/jpeg', 'image/png', 'application/pdf'])
    on conflict (id) do nothing;
  end if;
end $$;
