-- =====================================================================
-- Leanyis POS · Fase 2 · Inventario, clientes, caja, ventas, pagos y plan separe
-- =====================================================================
-- Reglas:
--   * El stock solo cambia a través de movimientos_inventario (trigger), y los movimientos
--     solo se crean desde funciones (ventas, entradas, traslados, anulaciones).
--   * Toda escritura exige puede_escribir(empresa) — el bloqueo por mensualidad aplica aquí.
--   * Un asesor solo vende y mueve caja en su sede.

create type public.material as enum ('oro', 'plata', 'esmeralda', 'laminado', 'otro');
create type public.metodo_pago as enum ('efectivo', 'tarjeta_debito', 'tarjeta_credito', 'nequi', 'daviplata', 'bre_b',
                                        'pse', 'transferencia', 'addi', 'sistecredito', 'otro');
create type public.tipo_movimiento as enum ('entrada', 'venta', 'separe', 'traslado_salida', 'traslado_entrada',
                                            'ajuste', 'anulacion', 'separe_cancelado');

-- Configuración comercial de la empresa
alter table public.empresas
  add column separe_abono_min_pct integer not null default 20 check (separe_abono_min_pct between 0 and 100),
  add column separe_plazo_dias integer not null default 60 check (separe_plazo_dias between 1 and 365),
  add column iva_pct numeric(5,2) not null default 19,
  add column prefijo_codigo text not null default 'LJ';

-- ---------- Precio del metal por gramo (lo fija la superadministradora) ----------
create table public.precios_metal (
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  clave text not null check (clave ~ '^[a-z0-9_]{2,30}$'),
  nombre text not null,
  precio_gramo integer not null check (precio_gramo >= 0),
  orden integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (empresa_id, clave)
);

-- ---------- Productos ----------
create table public.productos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  codigo text not null check (codigo ~ '^[A-Z0-9-]{3,30}$'),
  nombre text not null,
  descripcion text,
  material public.material not null,
  tipo text,                                  -- anillo, cadena, aretes, dije, pulsera, argolla, gema suelta...
  kilataje text,                              -- 18k, 14k, 925...
  peso_gramos numeric(8,2) check (peso_gramos >= 0),
  piedra text,                                -- esmeralda Muzo, circón...
  quilates numeric(6,2) check (quilates >= 0),
  certificado text,                           -- n.º certificado gemológico
  garantia_meses integer not null default 0,
  costo integer check (costo >= 0),
  precio integer not null check (precio >= 0),  -- con IVA incluido
  stock_minimo integer not null default 1,
  publicado_tienda boolean not null default false,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (empresa_id, codigo)
);
create index on public.productos (empresa_id, activo);
create index productos_busqueda on public.productos using gin (to_tsvector('spanish', nombre || ' ' || coalesce(tipo, '') || ' ' || codigo));

create table public.stock (
  producto_id uuid not null references public.productos (id) on delete cascade,
  sede_id uuid not null references public.sedes (id) on delete cascade,
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  cantidad integer not null default 0 check (cantidad >= 0),
  primary key (producto_id, sede_id)
);
create index on public.stock (empresa_id, sede_id);

create table public.movimientos_inventario (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  producto_id uuid not null references public.productos (id) on delete cascade,
  sede_id uuid not null references public.sedes (id),
  cantidad integer not null check (cantidad <> 0),   -- + entra, - sale
  tipo public.tipo_movimiento not null,
  referencia text,
  nota text,
  usuario_id uuid references auth.users (id),
  created_at timestamptz not null default now()
);
create index on public.movimientos_inventario (producto_id, created_at desc);

create or replace function public.aplicar_movimiento()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into stock (producto_id, sede_id, empresa_id, cantidad)
    values (new.producto_id, new.sede_id, new.empresa_id, greatest(new.cantidad, 0))
  on conflict (producto_id, sede_id) do update set cantidad = stock.cantidad + new.cantidad;
  if new.cantidad < 0 and not exists (select 1 from stock where producto_id = new.producto_id and sede_id = new.sede_id) then
    raise exception 'Sin stock';
  end if;
  return new;
exception when check_violation then
  raise exception 'No hay unidades suficientes de esta pieza en la sede';
end $$;
create trigger trg_aplicar_movimiento after insert on public.movimientos_inventario
  for each row execute function public.aplicar_movimiento();

-- ---------- Clientes ----------
create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  tipo_documento text not null default 'CC' check (tipo_documento in ('CC', 'CE', 'NIT', 'PAS', 'TI', 'PPT')),
  documento text,
  nombre text not null,
  telefono text,
  email text,
  ciudad text,
  fecha_nacimiento date,
  acepta_mensajes boolean not null default true,   -- Ley 1581 (habeas data)
  created_at timestamptz not null default now(),
  unique (empresa_id, documento)
);
create index on public.clientes (empresa_id, nombre);

-- ---------- Caja ----------
create table public.cajas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  sede_id uuid not null references public.sedes (id),
  base integer not null default 0 check (base >= 0),
  abierta_por uuid not null references auth.users (id),
  abierta_at timestamptz not null default now(),
  cerrada_por uuid references auth.users (id),
  cerrada_at timestamptz,
  efectivo_esperado integer,
  efectivo_contado integer,
  notas text
);
create unique index una_caja_abierta_por_sede on public.cajas (sede_id) where cerrada_at is null;

-- ---------- Ventas y separes ----------
create table public.consecutivos (
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  clave text not null,
  valor integer not null default 0,
  primary key (empresa_id, clave)
);

create table public.ventas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  sede_id uuid not null references public.sedes (id),
  numero text not null,                       -- V-000123 o PS-000045
  tipo text not null check (tipo in ('contado', 'separe')),
  estado text not null check (estado in ('pagada', 'separe_activo', 'separe_completado', 'separe_cancelado', 'anulada')),
  cliente_id uuid references public.clientes (id),
  asesor_id uuid not null references auth.users (id),
  caja_id uuid references public.cajas (id),
  subtotal integer not null,                  -- suma de líneas (IVA incluido)
  descuento integer not null default 0,
  total integer not null,
  iva integer not null,                       -- IVA contenido en el total
  vence_el date,                              -- solo separe
  entregado_at timestamptz,                   -- separe: cuándo se entregó la pieza
  notas text,
  anulada_motivo text,
  created_at timestamptz not null default now(),
  unique (empresa_id, numero)
);
create index on public.ventas (empresa_id, created_at desc);
create index on public.ventas (empresa_id, estado);

create table public.venta_items (
  id bigint generated always as identity primary key,
  venta_id uuid not null references public.ventas (id) on delete cascade,
  producto_id uuid not null references public.productos (id),
  descripcion text not null,
  codigo text not null,
  cantidad integer not null check (cantidad > 0),
  precio_unitario integer not null,
  descuento integer not null default 0,
  total integer not null
);
create index on public.venta_items (venta_id);

create table public.pagos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  venta_id uuid not null references public.ventas (id) on delete cascade,
  sede_id uuid not null references public.sedes (id),
  caja_id uuid references public.cajas (id),
  metodo public.metodo_pago not null,
  monto integer not null check (monto > 0),
  recibido integer,                           -- efectivo entregado por el cliente (para el cambio)
  referencia text,
  es_abono boolean not null default false,
  anulado boolean not null default false,
  usuario_id uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);
create index on public.pagos (venta_id);
create index on public.pagos (caja_id);

-- =====================================================================
-- Funciones
-- =====================================================================
create or replace function public.puede_operar_sede(p_sede uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from sedes s where s.id = p_sede and s.empresa_id = public.mi_empresa() and s.activa)
     and (public.mi_rol() in ('superadmin') or public.mi_sede() is null or public.mi_sede() = p_sede)
     and public.mi_rol() in ('superadmin', 'admin', 'asesor');
$$;

create or replace function public.exigir_escritura()
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v uuid := public.mi_empresa();
begin
  if v is null then raise exception 'Usuario sin empresa'; end if;
  if not public.puede_escribir(v) then
    raise exception 'El sistema está en solo lectura hasta que se pague la mensualidad';
  end if;
  return v;
end $$;

create or replace function public.siguiente_consecutivo(p_empresa uuid, p_clave text)
returns integer language plpgsql security definer set search_path = public as $$
declare v integer;
begin
  insert into consecutivos (empresa_id, clave, valor) values (p_empresa, p_clave, 1)
  on conflict (empresa_id, clave) do update set valor = consecutivos.valor + 1
  returning valor into v;
  return v;
end $$;

-- Código alfanumérico sugerido: LJ-AN-0001 (prefijo-tipo-consecutivo)
create or replace function public.sugerir_codigo(p_tipo text)
returns text language plpgsql security definer set search_path = public as $$
declare v_emp uuid := public.mi_empresa(); v_pre text; v_t text; v_n integer;
begin
  select prefijo_codigo into v_pre from empresas where id = v_emp;
  v_t := upper(left(regexp_replace(translate(coalesce(p_tipo, 'PZ'), 'áéíóúÁÉÍÓÚñÑ', 'aeiouAEIOUnN'), '[^A-Za-z]', '', 'g'), 2));
  if length(v_t) < 2 then v_t := 'PZ'; end if;
  loop
    v_n := public.siguiente_consecutivo(v_emp, 'codigo_' || v_t);
    exit when not exists (select 1 from productos where empresa_id = v_emp and codigo = v_pre || '-' || v_t || '-' || lpad(v_n::text, 4, '0'));
  end loop;
  return v_pre || '-' || v_t || '-' || lpad(v_n::text, 4, '0');
end $$;

-- Entrada de mercancía o ajuste (superadmin / admin)
create or replace function public.mover_inventario(p_producto uuid, p_sede uuid, p_cantidad integer, p_tipo public.tipo_movimiento, p_nota text)
returns void language plpgsql security definer set search_path = public as $$
declare v_emp uuid := public.exigir_escritura();
begin
  if public.mi_rol() not in ('superadmin', 'admin') then raise exception 'No autorizado'; end if;
  if p_tipo not in ('entrada', 'ajuste') then raise exception 'Tipo no permitido'; end if;
  if not exists (select 1 from productos where id = p_producto and empresa_id = v_emp) then raise exception 'Producto no encontrado'; end if;
  if not public.puede_operar_sede(p_sede) then raise exception 'No puedes mover inventario en esa sede'; end if;
  insert into movimientos_inventario (empresa_id, producto_id, sede_id, cantidad, tipo, nota, usuario_id)
    values (v_emp, p_producto, p_sede, p_cantidad, p_tipo, p_nota, auth.uid());
end $$;

create or replace function public.trasladar(p_producto uuid, p_origen uuid, p_destino uuid, p_cantidad integer, p_nota text)
returns void language plpgsql security definer set search_path = public as $$
declare v_emp uuid := public.exigir_escritura(); v_ref text;
begin
  if public.mi_rol() not in ('superadmin', 'admin') then raise exception 'No autorizado'; end if;
  if p_cantidad <= 0 or p_origen = p_destino then raise exception 'Traslado no válido'; end if;
  if not exists (select 1 from sedes where id in (p_origen, p_destino) and empresa_id = v_emp having count(*) = 2) then
    raise exception 'Sedes no válidas';
  end if;
  if public.mi_rol() = 'admin' and public.mi_sede() is not null and public.mi_sede() <> p_origen then
    raise exception 'Solo puedes trasladar desde tu sede';
  end if;
  v_ref := 'TR-' || lpad(public.siguiente_consecutivo(v_emp, 'traslado')::text, 5, '0');
  insert into movimientos_inventario (empresa_id, producto_id, sede_id, cantidad, tipo, referencia, nota, usuario_id) values
    (v_emp, p_producto, p_origen, -p_cantidad, 'traslado_salida', v_ref, p_nota, auth.uid()),
    (v_emp, p_producto, p_destino, p_cantidad, 'traslado_entrada', v_ref, p_nota, auth.uid());
end $$;

-- Caja
create or replace function public.abrir_caja(p_sede uuid, p_base integer)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_emp uuid := public.exigir_escritura(); v_id uuid;
begin
  if not public.puede_operar_sede(p_sede) then raise exception 'No puedes abrir caja en esa sede'; end if;
  if exists (select 1 from cajas where sede_id = p_sede and cerrada_at is null) then raise exception 'Ya hay una caja abierta en esta sede'; end if;
  insert into cajas (empresa_id, sede_id, base, abierta_por) values (v_emp, p_sede, greatest(p_base, 0), auth.uid()) returning id into v_id;
  return v_id;
end $$;

create or replace function public.efectivo_esperado(p_caja uuid)
returns integer language sql stable security definer set search_path = public as $$
  select c.base + coalesce((select sum(p.monto) from pagos p where p.caja_id = c.id and p.metodo = 'efectivo' and not p.anulado), 0)::integer
  from cajas c where c.id = p_caja;
$$;

create or replace function public.cerrar_caja(p_caja uuid, p_contado integer, p_notas text)
returns integer language plpgsql security definer set search_path = public as $$
declare v_emp uuid := public.mi_empresa(); v_sede uuid; v_esp integer;
begin
  -- Cerrar caja se permite incluso en solo lectura (para cuadrar el día).
  select sede_id into v_sede from cajas where id = p_caja and empresa_id = v_emp and cerrada_at is null;
  if v_sede is null then raise exception 'Caja no encontrada o ya cerrada'; end if;
  if not (public.puede_operar_sede(v_sede) or public.mi_rol() = 'contador') then raise exception 'No autorizado'; end if;
  v_esp := public.efectivo_esperado(p_caja);
  update cajas set cerrada_at = now(), cerrada_por = auth.uid(), efectivo_esperado = v_esp,
                   efectivo_contado = p_contado, notas = p_notas
   where id = p_caja;
  return p_contado - v_esp;   -- diferencia (+ sobra, - falta)
end $$;

-- Venta de contado o creación de separe.
-- p_items: [{"producto_id": uuid, "cantidad": int, "descuento": int}]
-- p_pagos: [{"metodo": text, "monto": int, "recibido": int?, "referencia": text?}]
create or replace function public.registrar_venta(p_sede uuid, p_tipo text, p_cliente uuid, p_items jsonb, p_pagos jsonb, p_notas text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_emp uuid := public.exigir_escritura();
  v_caja uuid; v_venta uuid; v_num text; v_sub integer := 0; v_desc integer := 0; v_total integer;
  v_pagado integer := 0; v_iva numeric; v_min integer; v_plazo integer; v_cambio integer := 0;
  it jsonb; pg jsonb; v_p record; v_cant integer; v_d integer;
begin
  if not public.puede_operar_sede(p_sede) then raise exception 'No puedes vender en esa sede'; end if;
  if p_tipo not in ('contado', 'separe') then raise exception 'Tipo de venta no válido'; end if;
  if jsonb_array_length(coalesce(p_items, '[]')) = 0 then raise exception 'Agrega al menos una pieza'; end if;
  if p_tipo = 'separe' and p_cliente is null then raise exception 'El plan separe necesita un cliente'; end if;
  if p_cliente is not null and not exists (select 1 from clientes where id = p_cliente and empresa_id = v_emp) then
    raise exception 'Cliente no válido';
  end if;
  select id into v_caja from cajas where sede_id = p_sede and cerrada_at is null;
  if v_caja is null then raise exception 'Abre la caja de la sede antes de vender'; end if;
  select iva_pct, separe_abono_min_pct, separe_plazo_dias into v_iva, v_min, v_plazo from empresas where id = v_emp;

  v_num := case when p_tipo = 'contado' then 'V-' else 'PS-' end
           || lpad(public.siguiente_consecutivo(v_emp, p_tipo)::text, 6, '0');
  insert into ventas (empresa_id, sede_id, numero, tipo, estado, cliente_id, asesor_id, caja_id, subtotal, total, iva, notas, vence_el)
    values (v_emp, p_sede, v_num, p_tipo, case when p_tipo = 'contado' then 'pagada' else 'separe_activo' end,
            p_cliente, auth.uid(), v_caja, 0, 0, 0, p_notas,
            case when p_tipo = 'separe' then (now() at time zone 'America/Bogota')::date + v_plazo end)
    returning id into v_venta;

  for it in select * from jsonb_array_elements(p_items) loop
    v_cant := (it->>'cantidad')::integer;
    v_d := greatest(coalesce((it->>'descuento')::integer, 0), 0);
    if v_cant is null or v_cant <= 0 then raise exception 'Cantidad no válida'; end if;
    select id, codigo, nombre, precio into v_p from productos
      where id = (it->>'producto_id')::uuid and empresa_id = v_emp and activo;
    if v_p.id is null then raise exception 'Pieza no encontrada'; end if;
    if v_d > v_p.precio * v_cant then raise exception 'Descuento mayor al precio en %', v_p.codigo; end if;
    insert into venta_items (venta_id, producto_id, descripcion, codigo, cantidad, precio_unitario, descuento, total)
      values (v_venta, v_p.id, v_p.nombre, v_p.codigo, v_cant, v_p.precio, v_d, v_p.precio * v_cant - v_d);
    -- La pieza sale del stock también en separe (queda apartada para el cliente)
    begin
      insert into movimientos_inventario (empresa_id, producto_id, sede_id, cantidad, tipo, referencia, usuario_id)
        values (v_emp, v_p.id, p_sede, -v_cant, case when p_tipo = 'contado' then 'venta' else 'separe' end::tipo_movimiento, v_num, auth.uid());
    exception when others then
      raise exception 'No hay unidades suficientes de % (%) en esta sede', v_p.nombre, v_p.codigo;
    end;
    v_sub := v_sub + v_p.precio * v_cant;
    v_desc := v_desc + v_d;
  end loop;
  v_total := v_sub - v_desc;

  for pg in select * from jsonb_array_elements(coalesce(p_pagos, '[]')) loop
    if coalesce((pg->>'monto')::integer, 0) <= 0 then continue; end if;
    insert into pagos (empresa_id, venta_id, sede_id, caja_id, metodo, monto, recibido, referencia, es_abono, usuario_id)
      values (v_emp, v_venta, p_sede, v_caja, (pg->>'metodo')::metodo_pago, (pg->>'monto')::integer,
              nullif(pg->>'recibido', '')::integer, nullif(pg->>'referencia', ''), p_tipo = 'separe', auth.uid());
    v_pagado := v_pagado + (pg->>'monto')::integer;
    if pg->>'metodo' = 'efectivo' and nullif(pg->>'recibido', '') is not null then
      v_cambio := v_cambio + greatest((pg->>'recibido')::integer - (pg->>'monto')::integer, 0);
    end if;
  end loop;

  if p_tipo = 'contado' and v_pagado <> v_total then
    raise exception 'Los pagos (%) deben sumar el total (%)', v_pagado, v_total;
  end if;
  if p_tipo = 'separe' then
    if v_pagado < ceil(v_total * v_min / 100.0) then
      raise exception 'El abono inicial debe ser al menos el % %% (%)', v_min, ceil(v_total * v_min / 100.0)::integer;
    end if;
    if v_pagado > v_total then raise exception 'El abono supera el total'; end if;
  end if;

  update ventas set subtotal = v_sub, descuento = v_desc, total = v_total,
         iva = round(v_total - v_total / (1 + v_iva / 100.0)),
         estado = case when p_tipo = 'separe' and v_pagado = v_total then 'separe_completado' else estado end
   where id = v_venta;
  return jsonb_build_object('id', v_venta, 'numero', v_num, 'total', v_total, 'pagado', v_pagado, 'cambio', v_cambio);
end $$;

create or replace function public.saldo_venta(p_venta uuid)
returns integer language sql stable security definer set search_path = public as $$
  select v.total - coalesce((select sum(monto) from pagos where venta_id = v.id and not anulado), 0)::integer
  from ventas v where v.id = p_venta and v.empresa_id = public.mi_empresa();
$$;

create or replace function public.registrar_abono(p_venta uuid, p_metodo public.metodo_pago, p_monto integer, p_recibido integer, p_referencia text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_emp uuid := public.exigir_escritura(); v record; v_caja uuid; v_saldo integer;
begin
  select * into v from ventas where id = p_venta and empresa_id = v_emp for update;
  if v.id is null or v.estado <> 'separe_activo' then raise exception 'El separe no está activo'; end if;
  if not public.puede_operar_sede(coalesce(public.mi_sede(), v.sede_id)) then raise exception 'No autorizado'; end if;
  -- El abono entra a la caja abierta de la sede del usuario (o de la sede del separe)
  select id into v_caja from cajas where cerrada_at is null and empresa_id = v_emp
    and sede_id = coalesce(public.mi_sede(), v.sede_id);
  if v_caja is null then raise exception 'Abre la caja antes de recibir abonos'; end if;
  v_saldo := public.saldo_venta(p_venta);
  if p_monto <= 0 or p_monto > v_saldo then raise exception 'El abono debe estar entre 1 y el saldo (%)', v_saldo; end if;
  insert into pagos (empresa_id, venta_id, sede_id, caja_id, metodo, monto, recibido, referencia, es_abono, usuario_id)
    select v_emp, p_venta, c.sede_id, v_caja, p_metodo, p_monto, p_recibido, nullif(p_referencia, ''), true, auth.uid()
    from cajas c where c.id = v_caja;
  v_saldo := v_saldo - p_monto;
  if v_saldo = 0 then update ventas set estado = 'separe_completado' where id = p_venta; end if;
  return jsonb_build_object('saldo', v_saldo, 'completado', v_saldo = 0,
                            'cambio', greatest(coalesce(p_recibido, p_monto) - p_monto, 0));
end $$;

create or replace function public.marcar_entregado(p_venta uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_emp uuid := public.exigir_escritura();
begin
  update ventas set entregado_at = now()
   where id = p_venta and empresa_id = v_emp and estado = 'separe_completado' and entregado_at is null
     and public.puede_operar_sede(sede_id);
  if not found then raise exception 'Solo se entrega un separe pagado por completo'; end if;
end $$;

-- Anular venta o cancelar separe (superadmin / admin): devuelve las piezas al stock.
create or replace function public.anular_venta(p_venta uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare v_emp uuid := public.exigir_escritura(); v record; it record;
begin
  if public.mi_rol() not in ('superadmin', 'admin') then raise exception 'Solo la administración puede anular'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Escribe el motivo'; end if;
  select * into v from ventas where id = p_venta and empresa_id = v_emp for update;
  if v.id is null or v.estado in ('anulada', 'separe_cancelado') then raise exception 'La venta ya está anulada'; end if;
  if v.entregado_at is not null then raise exception 'La pieza ya fue entregada'; end if;
  if public.mi_rol() = 'admin' and public.mi_sede() is not null and public.mi_sede() <> v.sede_id then
    raise exception 'Solo puedes anular ventas de tu sede';
  end if;
  for it in select * from venta_items where venta_id = p_venta loop
    insert into movimientos_inventario (empresa_id, producto_id, sede_id, cantidad, tipo, referencia, nota, usuario_id)
      values (v_emp, it.producto_id, v.sede_id, it.cantidad,
              case when v.tipo = 'separe' then 'separe_cancelado' else 'anulacion' end::tipo_movimiento, v.numero, p_motivo, auth.uid());
  end loop;
  -- En contado se anulan los pagos (devolución). En separe los abonos quedan registrados
  -- para decidir devolución o saldo a favor según la política de la joyería.
  if v.tipo = 'contado' then update pagos set anulado = true where venta_id = p_venta; end if;
  update ventas set estado = case when v.tipo = 'separe' then 'separe_cancelado' else 'anulada' end, anulada_motivo = p_motivo
   where id = p_venta;
  insert into auditoria (empresa_id, usuario_id, accion, detalle)
    values (v_emp, auth.uid(), 'anular_venta', jsonb_build_object('venta', v.numero, 'motivo', p_motivo, 'total', v.total));
end $$;

-- =====================================================================
-- RLS
-- =====================================================================
alter table public.precios_metal enable row level security;
alter table public.productos enable row level security;
alter table public.stock enable row level security;
alter table public.movimientos_inventario enable row level security;
alter table public.clientes enable row level security;
alter table public.cajas enable row level security;
alter table public.consecutivos enable row level security;
alter table public.ventas enable row level security;
alter table public.venta_items enable row level security;
alter table public.pagos enable row level security;

-- Lectura: toda la empresa (el contador también). Escritura directa solo donde se indica;
-- lo demás pasa por las funciones de arriba.
create policy "ver" on public.precios_metal for select using (empresa_id = public.mi_empresa());
create policy "superadmin fija precios" on public.precios_metal for all
  using (empresa_id = public.mi_empresa() and public.mi_rol() = 'superadmin' and public.puede_escribir(empresa_id))
  with check (empresa_id = public.mi_empresa() and public.mi_rol() = 'superadmin' and public.puede_escribir(empresa_id));

create policy "ver" on public.productos for select using (empresa_id = public.mi_empresa());
create policy "admin crea productos" on public.productos for insert
  with check (empresa_id = public.mi_empresa() and public.mi_rol() in ('superadmin', 'admin') and public.puede_escribir(empresa_id));
create policy "admin edita productos" on public.productos for update
  using (empresa_id = public.mi_empresa() and public.mi_rol() in ('superadmin', 'admin') and public.puede_escribir(empresa_id))
  with check (empresa_id = public.mi_empresa());

create policy "ver" on public.stock for select using (empresa_id = public.mi_empresa());
create policy "ver" on public.movimientos_inventario for select using (empresa_id = public.mi_empresa());

create policy "ver" on public.clientes for select
  using (empresa_id = public.mi_empresa() and public.mi_rol() in ('superadmin', 'admin', 'asesor', 'contador'));
create policy "equipo crea clientes" on public.clientes for insert
  with check (empresa_id = public.mi_empresa() and public.mi_rol() in ('superadmin', 'admin', 'asesor') and public.puede_escribir(empresa_id));
create policy "equipo edita clientes" on public.clientes for update
  using (empresa_id = public.mi_empresa() and public.mi_rol() in ('superadmin', 'admin', 'asesor') and public.puede_escribir(empresa_id))
  with check (empresa_id = public.mi_empresa());

create policy "ver" on public.cajas for select using (empresa_id = public.mi_empresa());
create policy "ver" on public.ventas for select using (empresa_id = public.mi_empresa());
create policy "ver" on public.venta_items for select
  using (exists (select 1 from ventas v where v.id = venta_id and v.empresa_id = public.mi_empresa()));
create policy "ver" on public.pagos for select using (empresa_id = public.mi_empresa());

revoke execute on function public.siguiente_consecutivo(uuid, text) from public, anon, authenticated;
