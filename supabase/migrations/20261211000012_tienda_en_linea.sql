-- Fase 5 · Tienda en línea: catálogo público por joyería, fotos de piezas y pedidos web.

alter table public.productos add column if not exists fotos text[] not null default '{}';

alter table public.empresas
  add column if not exists tienda_activa boolean not null default false,
  add column if not exists tienda_mensaje text,              -- frase de bienvenida del catálogo
  add column if not exists tienda_envios text,               -- condiciones de envío
  add column if not exists tienda_mostrar_precios boolean not null default true;

-- Bucket público de fotos (solo existe en Supabase; en la base de pruebas local se omite)
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('piezas', 'piezas', true, 3145728, array['image/webp', 'image/jpeg', 'image/png'])
    on conflict (id) do nothing;
  end if;
end $$;

create table public.pedidos_tienda (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  numero text not null,                                   -- W-000001
  nombre text not null,
  telefono text not null,
  email text,
  ciudad text,
  entrega text not null default 'recoger' check (entrega in ('recoger', 'envio')),
  sede_id uuid references public.sedes (id),             -- sede donde recoge
  direccion text,
  notas text,
  items jsonb not null,                                   -- [{producto_id, codigo, nombre, precio, cantidad}]
  total integer not null,
  estado text not null default 'nuevo' check (estado in ('nuevo', 'contactado', 'apartado', 'vendido', 'cancelado')),
  venta_numero text,
  atendido_por uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (empresa_id, numero)
);
create index on public.pedidos_tienda (empresa_id, estado, created_at desc);
create index on public.pedidos_tienda (telefono, created_at desc);

-- Crea un pedido desde la tienda pública. Solo el servidor la llama (con la llave de servicio).
-- Los precios salen de la base de datos, nunca del navegador.
create or replace function public.crear_pedido_tienda(p_slug text, p_items jsonb, p_datos jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  e record; v_items jsonb := '[]'; v_total integer := 0; it jsonb; p record; v_cant integer; v_num text; v_id uuid;
  v_tel text := regexp_replace(coalesce(p_datos->>'telefono', ''), '\D', '', 'g');
begin
  select id, tienda_activa into e from empresas where slug = p_slug;
  if e.id is null or not e.tienda_activa then raise exception 'Tienda no disponible'; end if;
  if public.estado_de_suscripcion(e.id) in ('solo_lectura', 'suspendida') then raise exception 'Tienda no disponible'; end if;
  if length(trim(coalesce(p_datos->>'nombre', ''))) < 3 then raise exception 'Escribe tu nombre'; end if;
  if length(v_tel) < 7 then raise exception 'Escribe un celular válido'; end if;
  if jsonb_array_length(coalesce(p_items, '[]')) = 0 or jsonb_array_length(p_items) > 10 then raise exception 'El pedido debe tener entre 1 y 10 piezas'; end if;
  -- Freno a abusos: máximo 5 pedidos por celular al día
  if (select count(*) from pedidos_tienda where telefono = v_tel and created_at > now() - interval '1 day') >= 5 then
    raise exception 'Ya recibimos varios pedidos de este celular hoy. Te contactaremos pronto.';
  end if;
  for it in select * from jsonb_array_elements(p_items) loop
    v_cant := least(greatest(coalesce((it->>'cantidad')::integer, 1), 1), 5);
    select pr.id, pr.codigo, pr.nombre, pr.precio, coalesce((select sum(cantidad) from stock s where s.producto_id = pr.id), 0) as disponible
      into p from productos pr
     where pr.id = (it->>'producto_id')::uuid and pr.empresa_id = e.id and pr.activo and pr.publicado_tienda;
    if p.id is null then raise exception 'Una de las piezas ya no está disponible'; end if;
    if p.disponible < v_cant then raise exception 'No hay unidades suficientes de %', p.nombre; end if;
    v_items := v_items || jsonb_build_object('producto_id', p.id, 'codigo', p.codigo, 'nombre', p.nombre, 'precio', p.precio, 'cantidad', v_cant);
    v_total := v_total + p.precio * v_cant;
  end loop;
  v_num := 'W-' || lpad(public.siguiente_consecutivo(e.id, 'pedido_web')::text, 6, '0');
  insert into pedidos_tienda (empresa_id, numero, nombre, telefono, email, ciudad, entrega, sede_id, direccion, notas, items, total)
  values (e.id, v_num, left(trim(p_datos->>'nombre'), 120), v_tel, nullif(left(trim(p_datos->>'email'), 120), ''),
          nullif(left(trim(p_datos->>'ciudad'), 80), ''),
          case when p_datos->>'entrega' = 'envio' then 'envio' else 'recoger' end,
          (select id from sedes where id = nullif(p_datos->>'sede_id', '')::uuid and empresa_id = e.id),
          nullif(left(trim(p_datos->>'direccion'), 200), ''), nullif(left(trim(p_datos->>'notas'), 500), ''), v_items, v_total)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'numero', v_num, 'total', v_total);
end $$;

create or replace function public.cambiar_estado_pedido(p_pedido uuid, p_estado text, p_venta text)
returns void language plpgsql security definer set search_path = public as $$
declare v_emp uuid := public.exigir_escritura();
begin
  if public.mi_rol() not in ('superadmin', 'admin', 'asesor') then raise exception 'No autorizado'; end if;
  if p_estado not in ('nuevo', 'contactado', 'apartado', 'vendido', 'cancelado') then raise exception 'Estado no válido'; end if;
  update pedidos_tienda set estado = p_estado, venta_numero = coalesce(nullif(trim(p_venta), ''), venta_numero),
         atendido_por = auth.uid(), updated_at = now()
   where id = p_pedido and empresa_id = v_emp;
  if not found then raise exception 'Pedido no encontrado'; end if;
end $$;

alter table public.pedidos_tienda enable row level security;
create policy "ver" on public.pedidos_tienda for select
  using (empresa_id = public.mi_empresa() and public.mi_rol() in ('superadmin', 'admin', 'asesor'));

revoke execute on function public.crear_pedido_tienda(text, jsonb, jsonb) from public, anon, authenticated;

-- Demo: tienda activa y piezas publicadas
update public.empresas set tienda_activa = true, tienda_mensaje = 'Joyas en oro 18k y esmeraldas colombianas, hechas para durar.'
 where id = '00000000-0000-4000-8000-0000000000d0';
update public.productos set publicado_tienda = true where empresa_id = '00000000-0000-4000-8000-0000000000d0';
