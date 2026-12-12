-- Fase 4 · Clientes y fidelización (puntos y niveles) + Taller (órdenes de reparación).

-- =====================================================================
-- Fidelización
-- =====================================================================
alter table public.empresas
  add column if not exists fidelizacion_activa boolean not null default true,
  add column if not exists puntos_cada integer not null default 10000 check (puntos_cada between 100 and 10000000),  -- 1 punto por cada $X
  add column if not exists valor_punto integer not null default 100 check (valor_punto between 1 and 100000),        -- $ que vale 1 punto al canjear
  add column if not exists nivel_oro integer not null default 3000000 check (nivel_oro > 0),                         -- compras 12 meses
  add column if not exists nivel_esmeralda integer not null default 10000000 check (nivel_esmeralda > 0);

alter table public.clientes
  add column if not exists puntos integer not null default 0 check (puntos >= 0),
  add column if not exists direccion text,
  add column if not exists notas text,
  add column if not exists talla_anillo text;

create table public.movimientos_puntos (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  venta_id uuid references public.ventas (id) on delete set null,
  tipo text not null check (tipo in ('compra', 'canje', 'reverso', 'devolucion_canje', 'ajuste')),
  puntos integer not null check (puntos <> 0),
  nota text,
  usuario_id uuid references auth.users (id),
  created_at timestamptz not null default now()
);
create index on public.movimientos_puntos (cliente_id, created_at desc);
create index on public.movimientos_puntos (venta_id);

create or replace function public.aplicar_puntos()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_saldo integer;
begin
  update clientes set puntos = puntos + new.puntos where id = new.cliente_id returning puntos into v_saldo;
  if v_saldo < 0 then raise exception 'El cliente no tiene puntos suficientes'; end if;
  return new;
end $$;
create trigger trg_aplicar_puntos after insert on public.movimientos_puntos
  for each row execute function public.aplicar_puntos();

-- Acumula puntos cuando la venta queda pagada (contado o separe completo) y los reversa si se anula.
create or replace function public.puntos_por_venta()
returns trigger language plpgsql security definer set search_path = public as $$
declare e record; v_base integer; v_pts integer; v_ganados integer; v_actual integer;
begin
  if new.cliente_id is null then return new; end if;
  select fidelizacion_activa, puntos_cada into e from empresas where id = new.empresa_id;
  if new.estado in ('pagada', 'separe_completado') and new.total > 0
     and not exists (select 1 from movimientos_puntos where venta_id = new.id and tipo = 'compra') then
    if not e.fidelizacion_activa then return new; end if;
    -- Lo pagado con puntos no genera puntos nuevos
    v_base := new.total - coalesce((select sum(monto) from pagos where venta_id = new.id and metodo::text = 'puntos' and not anulado), 0);
    v_pts := floor(greatest(v_base, 0)::numeric / e.puntos_cada);
    if v_pts > 0 then
      insert into movimientos_puntos (empresa_id, cliente_id, venta_id, tipo, puntos, nota, usuario_id)
        values (new.empresa_id, new.cliente_id, new.id, 'compra', v_pts, new.numero, auth.uid());
    end if;
  elsif new.estado in ('anulada', 'separe_cancelado') and old.estado is distinct from new.estado then
    select coalesce(sum(puntos), 0) into v_ganados from movimientos_puntos where venta_id = new.id and tipo in ('compra', 'reverso');
    select puntos into v_actual from clientes where id = new.cliente_id;
    v_pts := least(v_ganados, v_actual);   -- si ya los gastó, se quita lo que haya
    if v_pts > 0 then
      insert into movimientos_puntos (empresa_id, cliente_id, venta_id, tipo, puntos, nota, usuario_id)
        values (new.empresa_id, new.cliente_id, new.id, 'reverso', -v_pts, 'Anulación ' || new.numero, auth.uid());
    end if;
  end if;
  return new;
end $$;
create trigger trg_puntos_por_venta after update of estado, total on public.ventas
  for each row execute function public.puntos_por_venta();

-- Ajuste manual (superadmin / admin), auditado
create or replace function public.ajustar_puntos(p_cliente uuid, p_puntos integer, p_nota text)
returns integer language plpgsql security definer set search_path = public as $$
declare v_emp uuid := public.exigir_escritura(); v integer;
begin
  if public.mi_rol() not in ('superadmin', 'admin') then raise exception 'Solo la administración ajusta puntos'; end if;
  if coalesce(p_puntos, 0) = 0 then raise exception 'Escribe cuántos puntos sumar o restar'; end if;
  if coalesce(trim(p_nota), '') = '' then raise exception 'Escribe el motivo del ajuste'; end if;
  if not exists (select 1 from clientes where id = p_cliente and empresa_id = v_emp) then raise exception 'Cliente no válido'; end if;
  insert into movimientos_puntos (empresa_id, cliente_id, tipo, puntos, nota, usuario_id)
    values (v_emp, p_cliente, 'ajuste', p_puntos, p_nota, auth.uid());
  insert into auditoria (empresa_id, usuario_id, accion, detalle)
    values (v_emp, auth.uid(), 'ajustar_puntos', jsonb_build_object('cliente', p_cliente, 'puntos', p_puntos, 'motivo', p_nota));
  select puntos into v from clientes where id = p_cliente;
  return v;
end $$;

-- Resumen de compras por cliente (respeta RLS de quien consulta)
create or replace view public.clientes_resumen with (security_invoker = true) as
select c.id as cliente_id, c.empresa_id,
  count(v.id) filter (where v.estado in ('pagada', 'separe_completado'))::integer as compras,
  coalesce(sum(v.total) filter (where v.estado in ('pagada', 'separe_completado')), 0)::bigint as total_historico,
  coalesce(sum(v.total) filter (where v.estado in ('pagada', 'separe_completado') and v.created_at > now() - interval '12 months'), 0)::bigint as total_12m,
  max(v.created_at) filter (where v.estado in ('pagada', 'separe_completado', 'separe_activo')) as ultima_compra
from public.clientes c
left join public.ventas v on v.cliente_id = c.id
group by c.id, c.empresa_id;

-- =====================================================================
-- Taller
-- =====================================================================
create table public.ordenes_taller (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  sede_id uuid not null references public.sedes (id),
  numero text not null,                                  -- T-000001
  cliente_id uuid not null references public.clientes (id),
  tipo text not null check (tipo in ('reparacion', 'talla', 'grabado', 'limpieza', 'encargo', 'garantia', 'otro')),
  pieza text not null,                                   -- lo que deja el cliente
  trabajo text not null,                                 -- lo que hay que hacer
  peso_gramos numeric(8, 2),
  precio integer not null default 0 check (precio >= 0),
  costo integer not null default 0 check (costo >= 0),   -- lo que se le paga al joyero
  tecnico text,
  fecha_promesa date,
  estado text not null default 'recibida' check (estado in ('recibida', 'en_proceso', 'lista', 'entregada', 'cancelada')),
  notas text,
  creada_por uuid references auth.users (id),
  lista_at timestamptz,
  entregada_at timestamptz,
  cancelada_motivo text,
  created_at timestamptz not null default now(),
  unique (empresa_id, numero)
);
create index on public.ordenes_taller (empresa_id, estado, fecha_promesa);
create index on public.ordenes_taller (cliente_id);

-- Los pagos del taller usan la misma tabla de pagos (entran a la caja y a los cierres)
alter table public.pagos alter column venta_id drop not null;
alter table public.pagos add column if not exists orden_id uuid references public.ordenes_taller (id) on delete cascade;
alter table public.pagos add constraint pago_de_venta_u_orden check (num_nonnulls(venta_id, orden_id) = 1);
create index on public.pagos (orden_id);

-- Canje de puntos como medio de pago (ventas, abonos y taller)
create or replace function public.pago_con_puntos()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_cli uuid; v_val integer; v_pts integer; v_ref uuid := new.venta_id;
begin
  if new.metodo::text <> 'puntos' then return new; end if;
  select valor_punto into v_val from empresas where id = new.empresa_id;
  v_pts := ceil(new.monto::numeric / v_val);
  if new.venta_id is not null then select cliente_id into v_cli from ventas where id = new.venta_id;
  else select cliente_id into v_cli from ordenes_taller where id = new.orden_id; end if;
  if tg_op = 'INSERT' then
    if v_cli is null then raise exception 'Para pagar con puntos elige el cliente'; end if;
    if (select puntos from clientes where id = v_cli) < v_pts then
      raise exception 'El cliente no tiene puntos suficientes (necesita %)', v_pts;
    end if;
    insert into movimientos_puntos (empresa_id, cliente_id, venta_id, tipo, puntos, nota, usuario_id)
      values (new.empresa_id, v_cli, v_ref, 'canje', -v_pts, 'Canje por ' || new.monto, auth.uid());
  elsif new.anulado and not old.anulado then
    insert into movimientos_puntos (empresa_id, cliente_id, venta_id, tipo, puntos, nota, usuario_id)
      values (new.empresa_id, v_cli, v_ref, 'devolucion_canje', v_pts, 'Pago anulado', auth.uid());
  end if;
  return new;
end $$;
create trigger trg_pago_con_puntos after insert or update of anulado on public.pagos
  for each row execute function public.pago_con_puntos();

create or replace function public.saldo_orden(p_orden uuid)
returns integer language sql stable security definer set search_path = public as $$
  select o.precio - coalesce((select sum(monto) from pagos where orden_id = o.id and not anulado), 0)::integer
  from ordenes_taller o where o.id = p_orden and o.empresa_id = public.mi_empresa();
$$;

-- Caja abierta donde entra un pago del taller (sede del usuario, o la de la orden)
create or replace function public.caja_para_cobro(p_sede uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select id from cajas where cerrada_at is null and empresa_id = public.mi_empresa()
    and sede_id = coalesce(public.mi_sede(), p_sede);
$$;

create or replace function public.crear_orden_taller(
  p_sede uuid, p_cliente uuid, p_tipo text, p_pieza text, p_trabajo text, p_peso numeric,
  p_precio integer, p_costo integer, p_tecnico text, p_fecha_promesa date, p_notas text,
  p_anticipo integer, p_metodo public.metodo_pago, p_referencia text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_emp uuid := public.exigir_escritura(); v_id uuid; v_num text; v_caja uuid;
begin
  if not public.puede_operar_sede(p_sede) then raise exception 'No puedes recibir trabajos en esa sede'; end if;
  if not exists (select 1 from clientes where id = p_cliente and empresa_id = v_emp) then raise exception 'Elige el cliente'; end if;
  if coalesce(trim(p_pieza), '') = '' or coalesce(trim(p_trabajo), '') = '' then raise exception 'Describe la pieza y el trabajo'; end if;
  if coalesce(p_anticipo, 0) > coalesce(p_precio, 0) then raise exception 'El anticipo supera el valor del trabajo'; end if;
  v_num := 'T-' || lpad(public.siguiente_consecutivo(v_emp, 'taller')::text, 6, '0');
  insert into ordenes_taller (empresa_id, sede_id, numero, cliente_id, tipo, pieza, trabajo, peso_gramos, precio, costo,
                              tecnico, fecha_promesa, notas, creada_por)
    values (v_emp, p_sede, v_num, p_cliente, p_tipo, trim(p_pieza), trim(p_trabajo), p_peso, greatest(coalesce(p_precio, 0), 0),
            greatest(coalesce(p_costo, 0), 0), nullif(trim(p_tecnico), ''), p_fecha_promesa, nullif(trim(p_notas), ''), auth.uid())
    returning id into v_id;
  if coalesce(p_anticipo, 0) > 0 then
    v_caja := public.caja_para_cobro(p_sede);
    if v_caja is null then raise exception 'Abre la caja para recibir el anticipo'; end if;
    insert into pagos (empresa_id, orden_id, sede_id, caja_id, metodo, monto, referencia, es_abono, usuario_id)
      select v_emp, v_id, c.sede_id, v_caja, coalesce(p_metodo, 'efectivo'), p_anticipo, nullif(p_referencia, ''), true, auth.uid()
      from cajas c where c.id = v_caja;
  end if;
  return jsonb_build_object('id', v_id, 'numero', v_num);
end $$;

create or replace function public.cobrar_orden(p_orden uuid, p_metodo public.metodo_pago, p_monto integer, p_recibido integer, p_referencia text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_emp uuid := public.exigir_escritura(); o record; v_caja uuid; v_saldo integer;
begin
  select * into o from ordenes_taller where id = p_orden and empresa_id = v_emp for update;
  if o.id is null or o.estado in ('entregada', 'cancelada') then raise exception 'La orden ya está cerrada'; end if;
  if not public.puede_operar_sede(coalesce(public.mi_sede(), o.sede_id)) then raise exception 'No autorizado'; end if;
  v_caja := public.caja_para_cobro(o.sede_id);
  if v_caja is null then raise exception 'Abre la caja antes de cobrar'; end if;
  v_saldo := public.saldo_orden(p_orden);
  if p_monto <= 0 or p_monto > v_saldo then raise exception 'El pago debe estar entre 1 y el saldo (%)', v_saldo; end if;
  insert into pagos (empresa_id, orden_id, sede_id, caja_id, metodo, monto, recibido, referencia, es_abono, usuario_id)
    select v_emp, p_orden, c.sede_id, v_caja, p_metodo, p_monto, p_recibido, nullif(p_referencia, ''), true, auth.uid()
    from cajas c where c.id = v_caja;
  return jsonb_build_object('saldo', v_saldo - p_monto, 'cambio', greatest(coalesce(p_recibido, p_monto) - p_monto, 0));
end $$;

-- Cambia el estado: recibida → en_proceso → lista → entregada; cancelar solo administración.
create or replace function public.avanzar_orden(p_orden uuid, p_estado text, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare v_emp uuid := public.exigir_escritura(); o record;
begin
  select * into o from ordenes_taller where id = p_orden and empresa_id = v_emp for update;
  if o.id is null then raise exception 'Orden no encontrada'; end if;
  if not public.puede_operar_sede(o.sede_id) and public.mi_rol() <> 'superadmin' then raise exception 'No autorizado'; end if;
  if o.estado in ('entregada', 'cancelada') then raise exception 'La orden ya está cerrada'; end if;
  if p_estado not in ('recibida', 'en_proceso', 'lista', 'entregada', 'cancelada') then raise exception 'Estado no válido'; end if;
  if p_estado = 'entregada' and public.saldo_orden(p_orden) > 0 then
    raise exception 'Cobra el saldo (%) antes de entregar', public.saldo_orden(p_orden);
  end if;
  if p_estado = 'cancelada' then
    if public.mi_rol() not in ('superadmin', 'admin') then raise exception 'Solo la administración cancela órdenes'; end if;
    if coalesce(trim(p_motivo), '') = '' then raise exception 'Escribe el motivo'; end if;
  end if;
  update ordenes_taller set estado = p_estado,
    lista_at = case when p_estado = 'lista' then now() else lista_at end,
    entregada_at = case when p_estado = 'entregada' then now() else entregada_at end,
    cancelada_motivo = case when p_estado = 'cancelada' then p_motivo else cancelada_motivo end
   where id = p_orden;
end $$;

-- Ajusta valor, costo, joyero y fecha mientras la orden esté abierta
create or replace function public.actualizar_orden(p_orden uuid, p_precio integer, p_costo integer, p_tecnico text, p_fecha_promesa date, p_notas text)
returns void language plpgsql security definer set search_path = public as $$
declare v_emp uuid := public.exigir_escritura(); o record; v_pagado integer;
begin
  select * into o from ordenes_taller where id = p_orden and empresa_id = v_emp for update;
  if o.id is null or o.estado in ('entregada', 'cancelada') then raise exception 'La orden ya está cerrada'; end if;
  if not public.puede_operar_sede(o.sede_id) and public.mi_rol() <> 'superadmin' then raise exception 'No autorizado'; end if;
  v_pagado := o.precio - public.saldo_orden(p_orden);
  if p_precio < v_pagado then raise exception 'El valor no puede ser menor a lo ya pagado (%)', v_pagado; end if;
  update ordenes_taller set precio = p_precio, costo = greatest(coalesce(p_costo, 0), 0), tecnico = nullif(trim(p_tecnico), ''),
    fecha_promesa = p_fecha_promesa, notas = nullif(trim(p_notas), '')
   where id = p_orden;
end $$;

-- =====================================================================
-- RLS
-- =====================================================================
alter table public.movimientos_puntos enable row level security;
alter table public.ordenes_taller enable row level security;
create policy "ver" on public.movimientos_puntos for select using (empresa_id = public.mi_empresa());
create policy "ver" on public.ordenes_taller for select using (empresa_id = public.mi_empresa());

grant select on public.clientes_resumen to authenticated, service_role;
revoke execute on function public.caja_para_cobro(uuid) from public, anon, authenticated;

-- Datos de ejemplo en la demo
update public.clientes set puntos = 0 where empresa_id = '00000000-0000-4000-8000-0000000000d0';
insert into public.movimientos_puntos (empresa_id, cliente_id, tipo, puntos, nota)
select c.empresa_id, c.id, 'ajuste', x.p, 'Puntos de demostración'
from public.clientes c join (values ('1000000001', 320), ('1000000002', 85)) as x(doc, p) on x.doc = c.documento
where c.empresa_id = '00000000-0000-4000-8000-0000000000d0'
  and not exists (select 1 from public.movimientos_puntos m where m.empresa_id = c.empresa_id);
update public.clientes set fecha_nacimiento = (date_trunc('month', now()) + interval '19 days' - interval '31 years')::date
 where empresa_id = '00000000-0000-4000-8000-0000000000d0' and documento = '1000000001' and fecha_nacimiento is null;

insert into public.ordenes_taller (empresa_id, sede_id, numero, cliente_id, tipo, pieza, trabajo, peso_gramos, precio, costo, tecnico, fecha_promesa, estado)
select '00000000-0000-4000-8000-0000000000d0', '00000000-0000-4000-8000-0000000000d1', x.num, c.id, x.tipo, x.pieza, x.trabajo, x.peso, x.precio, x.costo, x.tecnico,
       (now() at time zone 'America/Bogota')::date + x.dias, x.estado
from (values
  ('DEMO-T-1', '1000000001', 'talla', 'Anillo oro 18k con esmeralda', 'Subir de talla 6 a 7', 3.1, 80000, 35000, 'Joyero Demo', 3, 'en_proceso'),
  ('DEMO-T-2', '1000000002', 'reparacion', 'Cadena oro 18k rota', 'Soldar eslabón y limpiar', 6.8, 60000, 25000, 'Joyero Demo', 0, 'lista'),
  ('DEMO-T-3', '1000000003', 'grabado', 'Argolla de matrimonio', 'Grabar "A & J 2026" por dentro', null, 45000, 15000, null, 5, 'recibida')
) as x(num, doc, tipo, pieza, trabajo, peso, precio, costo, tecnico, dias, estado)
join public.clientes c on c.documento = x.doc and c.empresa_id = '00000000-0000-4000-8000-0000000000d0'
on conflict (empresa_id, numero) do nothing;
