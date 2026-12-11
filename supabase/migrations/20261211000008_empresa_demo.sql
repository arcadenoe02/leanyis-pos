-- Empresa de demostración para el dueño de la plataforma: probar la app con cada rol
-- sin ver datos reales de los clientes.

alter table public.empresas add column if not exists es_demo boolean not null default false;

-- Datos de ejemplo (ficticios)
insert into public.empresas (id, nombre, slug, es_demo)
values ('00000000-0000-4000-8000-0000000000d0', 'Joyería Demo', 'demo', true)
on conflict (id) do update set es_demo = true;

insert into public.suscripciones (empresa_id, plan_id, pagado_hasta, nota_interna)
values ('00000000-0000-4000-8000-0000000000d0', 'cadena', '2099-12-31', 'Empresa de demostración de la plataforma')
on conflict (empresa_id) do nothing;

insert into public.sedes (id, empresa_id, nombre, ciudad) values
  ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d0', 'Sede Centro', 'Bogotá'),
  ('00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000d0', 'Sede Norte', 'Bogotá')
on conflict (id) do nothing;

insert into public.productos (id, empresa_id, codigo, nombre, material, tipo, kilataje, peso_gramos, piedra, quilates, precio, costo, garantia_meses) values
  ('00000000-0000-4000-8000-00000000de01', '00000000-0000-4000-8000-0000000000d0', 'DEMO-0001', 'Solitario esmeralda talla esmeralda', 'oro', 'Anillo', '18k', 3.10, 'Esmeralda', 0.80, 3450000, 2100000, 12),
  ('00000000-0000-4000-8000-00000000de02', '00000000-0000-4000-8000-0000000000d0', 'DEMO-0002', 'Cadena tejido cartier 50 cm', 'oro', 'Cadena', '18k', 7.40, null, null, 2890000, 2050000, 12),
  ('00000000-0000-4000-8000-00000000de03', '00000000-0000-4000-8000-0000000000d0', 'DEMO-0003', 'Argollas de matrimonio (par)', 'oro', 'Argolla', '18k', 8.00, null, null, 3150000, 2300000, 12),
  ('00000000-0000-4000-8000-00000000de04', '00000000-0000-4000-8000-0000000000d0', 'DEMO-0004', 'Aretes topo esmeralda', 'oro', 'Aretes', '18k', 1.60, 'Esmeralda', 0.40, 1280000, 760000, 12),
  ('00000000-0000-4000-8000-00000000de05', '00000000-0000-4000-8000-0000000000d0', 'DEMO-0005', 'Pulsera eslabón plata 925', 'plata', 'Pulsera', '925', 12.00, null, null, 185000, 90000, 6),
  ('00000000-0000-4000-8000-00000000de06', '00000000-0000-4000-8000-0000000000d0', 'DEMO-0006', 'Dije corazón laminado', 'laminado', 'Dije', null, null, null, null, 65000, 22000, 3),
  ('00000000-0000-4000-8000-00000000de07', '00000000-0000-4000-8000-0000000000d0', 'DEMO-0007', 'Esmeralda suelta 1,2 ct', 'esmeralda', 'Gema suelta', null, null, 'Esmeralda', 1.20, 4200000, 2900000, 0),
  ('00000000-0000-4000-8000-00000000de08', '00000000-0000-4000-8000-0000000000d0', 'DEMO-0008', 'Anillo plata con circón', 'plata', 'Anillo', '925', 4.20, 'Circón', null, 120000, 48000, 6)
on conflict (id) do nothing;

-- Stock inicial (solo si la demo aún no tiene movimientos)
insert into public.movimientos_inventario (empresa_id, producto_id, sede_id, cantidad, tipo, nota)
select '00000000-0000-4000-8000-0000000000d0', p.id, s.sede, s.n, 'entrada', 'Stock de demostración'
from (values
  ('00000000-0000-4000-8000-00000000de01'::uuid, '00000000-0000-4000-8000-0000000000d1'::uuid, 2),
  ('00000000-0000-4000-8000-00000000de02', '00000000-0000-4000-8000-0000000000d1', 3),
  ('00000000-0000-4000-8000-00000000de03', '00000000-0000-4000-8000-0000000000d1', 4),
  ('00000000-0000-4000-8000-00000000de04', '00000000-0000-4000-8000-0000000000d2', 3),
  ('00000000-0000-4000-8000-00000000de05', '00000000-0000-4000-8000-0000000000d1', 8),
  ('00000000-0000-4000-8000-00000000de05', '00000000-0000-4000-8000-0000000000d2', 5),
  ('00000000-0000-4000-8000-00000000de06', '00000000-0000-4000-8000-0000000000d2', 20),
  ('00000000-0000-4000-8000-00000000de07', '00000000-0000-4000-8000-0000000000d1', 1),
  ('00000000-0000-4000-8000-00000000de08', '00000000-0000-4000-8000-0000000000d2', 6)
) as s(producto, sede, n)
join public.productos p on p.id = s.producto
where not exists (select 1 from public.movimientos_inventario m where m.empresa_id = '00000000-0000-4000-8000-0000000000d0');

insert into public.clientes (empresa_id, documento, nombre, telefono, ciudad) values
  ('00000000-0000-4000-8000-0000000000d0', '1000000001', 'Cliente Demo Uno', '3000000001', 'Bogotá'),
  ('00000000-0000-4000-8000-0000000000d0', '1000000002', 'Cliente Demo Dos', '3000000002', 'Medellín'),
  ('00000000-0000-4000-8000-0000000000d0', '1000000003', 'Cliente Demo Tres', '3000000003', 'Cali')
on conflict (empresa_id, documento) do nothing;

-- El dueño de la plataforma solo puede tener perfil en la empresa demo: nunca entra como
-- usuario a la empresa de un cliente.
create or replace function public.dueno_solo_en_demo()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from plataforma_admins where user_id = new.id)
     and not exists (select 1 from empresas where id = new.empresa_id and es_demo) then
    raise exception 'El dueño de la plataforma solo puede tener perfil en la empresa demo';
  end if;
  return new;
end $$;
drop trigger if exists trg_dueno_solo_en_demo on public.perfiles;
create trigger trg_dueno_solo_en_demo before insert or update on public.perfiles
  for each row execute function public.dueno_solo_en_demo();
revoke execute on function public.dueno_solo_en_demo() from public, anon, authenticated;

-- Entra (o cambia de rol) en la empresa demo. Solo el dueño de la plataforma.
create or replace function public.entrar_demo(p_rol public.rol_usuario, p_sede uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_demo uuid;
  v_sede uuid;
  v_nombre text;
begin
  if not public.es_plataforma_admin() then
    raise exception 'Solo el dueño de la plataforma puede usar la demo';
  end if;
  select id into v_demo from empresas where es_demo order by id limit 1;
  if v_demo is null then raise exception 'No existe la empresa demo'; end if;
  if p_sede is not null then
    select id into v_sede from sedes where id = p_sede and empresa_id = v_demo;
  end if;
  if v_sede is null and p_rol = 'asesor' then
    select id into v_sede from sedes where empresa_id = v_demo and activa order by created_at limit 1;
  end if;
  v_nombre := 'Prueba · ' || case p_rol when 'superadmin' then 'Superadmin' when 'admin' then 'Administrador'
                                        when 'asesor' then 'Asesor' else 'Contador' end;
  insert into perfiles (id, empresa_id, nombre, rol, sede_id, activo)
  values (auth.uid(), v_demo, v_nombre, p_rol, v_sede, true)
  on conflict (id) do update set rol = excluded.rol, sede_id = excluded.sede_id, nombre = excluded.nombre, activo = true;
end $$;
revoke execute on function public.entrar_demo(public.rol_usuario, uuid) from public, anon;
grant execute on function public.entrar_demo(public.rol_usuario, uuid) to authenticated;

-- Dentro del POS, el dueño de la plataforma (en la demo) no debe ver sedes ni equipos de
-- los clientes. El panel /plataforma lee esos datos con la llave de servicio.
drop policy if exists "ver sedes de mi empresa" on public.sedes;
create policy "ver sedes de mi empresa" on public.sedes for select
  using (empresa_id = public.mi_empresa());
drop policy if exists "ver equipo de mi empresa" on public.perfiles;
create policy "ver equipo de mi empresa" on public.perfiles for select
  using (empresa_id = public.mi_empresa() or id = auth.uid());
