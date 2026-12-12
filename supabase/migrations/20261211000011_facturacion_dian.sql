-- Fase 4 · Facturación electrónica DIAN (documento equivalente POS electrónico) vía proveedor tecnológico.
-- Proveedor inicial: MATIAS API. El dueño de la plataforma configura cada joyería desde /plataforma.

create table public.config_dian (
  empresa_id uuid primary key references public.empresas (id) on delete cascade,
  activo boolean not null default false,
  proveedor text not null default 'matias' check (proveedor in ('matias')),
  ambiente text not null default 'pruebas' check (ambiente in ('pruebas', 'produccion')),
  api_url text not null default 'https://sandbox-api.matias-api.com/api/ubl2.1',
  tipo_documento integer not null default 20 check (tipo_documento in (20)),   -- 20 = documento equivalente POS
  resolucion_numero text,
  prefijo text,
  numero_desde integer check (numero_desde > 0),
  numero_hasta integer check (numero_hasta > 0),
  siguiente_numero integer check (siguiente_numero > 0),
  vigente_desde date,
  vigente_hasta date,
  terminal text not null default 'CAJA-1',
  envio_automatico boolean not null default true,
  updated_at timestamptz not null default now()
);

-- La llave del proveedor vive aparte y SIN políticas: solo el servidor (llave de servicio) la lee.
create table public.credenciales_dian (
  empresa_id uuid primary key references public.empresas (id) on delete cascade,
  token text not null,
  updated_at timestamptz not null default now()
);

create table public.documentos_dian (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  venta_id uuid not null unique references public.ventas (id) on delete cascade,
  tipo_documento integer not null,
  ambiente text not null,
  prefijo text,
  numero integer not null,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'validando', 'aceptado', 'rechazado', 'error')),
  cufe text,
  uuid_envio text,
  mensaje text,
  qr_url text,
  pdf_url text,
  intentos integer not null default 0,
  respuesta jsonb,
  created_at timestamptz not null default now(),
  enviado_at timestamptz,
  unique (empresa_id, ambiente, prefijo, numero)
);
create index on public.documentos_dian (empresa_id, created_at desc);
create index on public.documentos_dian (empresa_id, estado);

-- Reserva (o devuelve) el número DIAN de una venta. Solo el servidor la llama.
create or replace function public.reservar_documento_dian(p_venta uuid)
returns public.documentos_dian language plpgsql security definer set search_path = public as $$
declare v record; c record; d documentos_dian; v_hoy date := (now() at time zone 'America/Bogota')::date;
begin
  select * into d from documentos_dian where venta_id = p_venta;
  if d.id is not null then return d; end if;
  select * into v from ventas where id = p_venta;
  if v.id is null then raise exception 'Venta no encontrada'; end if;
  if v.estado not in ('pagada', 'separe_completado') then raise exception 'Solo se emite el documento de una venta pagada'; end if;
  select * into c from config_dian where empresa_id = v.empresa_id for update;
  if c.empresa_id is null or not c.activo then raise exception 'La facturación electrónica no está activa'; end if;
  if c.resolucion_numero is null or c.siguiente_numero is null then raise exception 'Falta la resolución de numeración DIAN'; end if;
  if c.numero_hasta is not null and c.siguiente_numero > c.numero_hasta then raise exception 'Se agotó el rango de numeración de la resolución'; end if;
  if c.vigente_hasta is not null and v_hoy > c.vigente_hasta then raise exception 'La resolución de numeración DIAN está vencida'; end if;
  insert into documentos_dian (empresa_id, venta_id, tipo_documento, ambiente, prefijo, numero)
    values (v.empresa_id, p_venta, c.tipo_documento, c.ambiente, c.prefijo, c.siguiente_numero)
    returning * into d;
  update config_dian set siguiente_numero = siguiente_numero + 1 where empresa_id = v.empresa_id;
  return d;
end $$;

alter table public.config_dian enable row level security;
alter table public.credenciales_dian enable row level security;
alter table public.documentos_dian enable row level security;

create policy "ver" on public.config_dian for select
  using (empresa_id = public.mi_empresa() or public.es_plataforma_admin());
create policy "plataforma configura" on public.config_dian for all
  using (public.es_plataforma_admin()) with check (public.es_plataforma_admin());
create policy "ver" on public.documentos_dian for select
  using (empresa_id = public.mi_empresa());

revoke all on public.credenciales_dian from anon, authenticated;
revoke execute on function public.reservar_documento_dian(uuid) from public, anon, authenticated;
