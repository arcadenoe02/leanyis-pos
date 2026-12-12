-- Tienda 2: pago en línea con las llaves Wompi de cada joyería y solicitudes "Tu diseño".

-- ---------- Pago en línea ----------
alter table public.empresas add column if not exists tienda_pago_en_linea boolean not null default false;

-- Llaves Wompi de la joyería: solo el servidor (llave de servicio) las lee.
create table public.credenciales_wompi (
  empresa_id uuid primary key references public.empresas (id) on delete cascade,
  llave_publica text not null,          -- pub_test_… o pub_prod_…
  secreto_integridad text not null,
  secreto_eventos text not null,
  updated_at timestamptz not null default now()
);
alter table public.credenciales_wompi enable row level security;
revoke all on public.credenciales_wompi from anon, authenticated;

alter table public.pedidos_tienda
  add column if not exists forma_pago text not null default 'whatsapp' check (forma_pago in ('whatsapp', 'en_linea')),
  add column if not exists pago_estado text check (pago_estado in ('pendiente', 'aprobado', 'rechazado')),
  add column if not exists pago_transaccion text,
  add column if not exists pagado_at timestamptz;

-- Registra el resultado de una transacción de Wompi ya verificada por el servidor.
-- Idempotente; un pago aprobado no se revierte con eventos posteriores.
create or replace function public.registrar_pago_pedido(p_pedido uuid, p_transaccion text, p_estado text, p_monto integer)
returns text language plpgsql security definer set search_path = public as $$
declare p record;
begin
  select id, empresa_id, total, pago_estado into p from pedidos_tienda where id = p_pedido for update;
  if p.id is null then raise exception 'Pedido no encontrado'; end if;
  if p.pago_estado = 'aprobado' then return 'aprobado'; end if;
  if p_estado = 'APPROVED' then
    if p_monto < p.total then
      insert into auditoria (empresa_id, accion, detalle)
      values (p.empresa_id, 'pago_tienda_monto_incorrecto', jsonb_build_object('pedido', p.id, 'pagado', p_monto, 'esperado', p.total));
      return 'monto';
    end if;
    update pedidos_tienda set pago_estado = 'aprobado', pago_transaccion = p_transaccion, pagado_at = now(),
           estado = case when estado = 'nuevo' then 'apartado' else estado end, updated_at = now()
     where id = p.id;
    return 'aprobado';
  elsif p_estado in ('DECLINED', 'VOIDED', 'ERROR') then
    update pedidos_tienda set pago_estado = 'rechazado', pago_transaccion = p_transaccion, updated_at = now() where id = p.id;
    return 'rechazado';
  end if;
  return 'pendiente';
end $$;
revoke execute on function public.registrar_pago_pedido(uuid, text, text, integer) from public, anon, authenticated;

-- ---------- Tu diseño ----------
create table public.disenos_tienda (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  numero text not null,                                  -- D-000001
  nombre text not null,
  telefono text not null,
  email text,
  pieza text not null,                                   -- anillo, cadena, aretes…
  material text,
  piedra text,
  ocasion text,
  presupuesto text,
  fecha_deseada date,
  talla text,
  descripcion text not null,
  imagenes text[] not null default '{}',                 -- rutas en el bucket privado "disenos"
  estado text not null default 'nuevo' check (estado in ('nuevo', 'en_conversacion', 'cotizado', 'aceptado', 'descartado')),
  atendido_por uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (empresa_id, numero)
);
create index on public.disenos_tienda (empresa_id, estado, created_at desc);
create index on public.disenos_tienda (telefono, created_at desc);

create or replace function public.crear_diseno_tienda(p_slug text, p_datos jsonb, p_imagenes text[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  e record; v_num text; v_id uuid;
  v_tel text := regexp_replace(coalesce(p_datos->>'telefono', ''), '\D', '', 'g');
begin
  select id, tienda_activa into e from empresas where slug = p_slug;
  if e.id is null or not e.tienda_activa then raise exception 'Tienda no disponible'; end if;
  if public.estado_de_suscripcion(e.id) in ('solo_lectura', 'suspendida') then raise exception 'Tienda no disponible'; end if;
  if length(trim(coalesce(p_datos->>'nombre', ''))) < 3 then raise exception 'Escribe tu nombre'; end if;
  if length(v_tel) < 7 then raise exception 'Escribe un celular válido'; end if;
  if length(trim(coalesce(p_datos->>'descripcion', ''))) < 10 then raise exception 'Cuéntanos un poco más de tu idea'; end if;
  if coalesce(array_length(p_imagenes, 1), 0) > 4 then raise exception 'Máximo 4 imágenes'; end if;
  if exists (select 1 from unnest(coalesce(p_imagenes, '{}')) r where r not like e.id::text || '/%') then raise exception 'Imagen no válida'; end if;
  if (select count(*) from disenos_tienda where telefono = v_tel and created_at > now() - interval '1 day') >= 3 then
    raise exception 'Ya recibimos varias ideas de este celular hoy. Te contactaremos pronto.';
  end if;
  v_num := 'D-' || lpad(public.siguiente_consecutivo(e.id, 'diseno_web')::text, 6, '0');
  insert into disenos_tienda (empresa_id, numero, nombre, telefono, email, pieza, material, piedra, ocasion, presupuesto, fecha_deseada, talla, descripcion, imagenes)
  values (e.id, v_num, left(trim(p_datos->>'nombre'), 120), v_tel, nullif(left(trim(p_datos->>'email'), 120), ''),
          left(coalesce(nullif(trim(p_datos->>'pieza'), ''), 'Otra'), 40), nullif(left(trim(p_datos->>'material'), 40), ''),
          nullif(left(trim(p_datos->>'piedra'), 60), ''), nullif(left(trim(p_datos->>'ocasion'), 60), ''),
          nullif(left(trim(p_datos->>'presupuesto'), 60), ''),
          case when coalesce(p_datos->>'fecha_deseada', '') ~ '^\d{4}-\d{2}-\d{2}$' then (p_datos->>'fecha_deseada')::date end,
          nullif(left(trim(p_datos->>'talla'), 20), ''), left(trim(p_datos->>'descripcion'), 1500), coalesce(p_imagenes, '{}'))
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'numero', v_num);
end $$;
revoke execute on function public.crear_diseno_tienda(text, jsonb, text[]) from public, anon, authenticated;

create or replace function public.cambiar_estado_diseno(p_diseno uuid, p_estado text)
returns void language plpgsql security definer set search_path = public as $$
declare v_emp uuid := public.exigir_escritura();
begin
  if public.mi_rol() not in ('superadmin', 'admin', 'asesor') then raise exception 'No autorizado'; end if;
  if p_estado not in ('nuevo', 'en_conversacion', 'cotizado', 'aceptado', 'descartado') then raise exception 'Estado no válido'; end if;
  update disenos_tienda set estado = p_estado, atendido_por = auth.uid(), updated_at = now()
   where id = p_diseno and empresa_id = v_emp;
  if not found then raise exception 'Solicitud no encontrada'; end if;
end $$;

alter table public.disenos_tienda enable row level security;
create policy "ver" on public.disenos_tienda for select
  using (empresa_id = public.mi_empresa() and public.mi_rol() in ('superadmin', 'admin', 'asesor'));

-- Bucket PRIVADO para las imágenes que suben los clientes (se ven con enlaces firmados).
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('disenos', 'disenos', false, 3145728, array['image/webp', 'image/jpeg', 'image/png'])
    on conflict (id) do nothing;
  end if;
end $$;
