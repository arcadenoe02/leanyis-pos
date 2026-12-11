-- Datos que toda instalación necesita, aplicados con las migraciones (sin pasos manuales).

-- Planes de la mensualidad
insert into public.planes (id, nombre, precio_mensual, precio_anual, max_sedes, max_usuarios, tienda_en_linea, orden) values
  ('esencial', 'Esencial', 149000, 1490000, 1, 5, false, 1),
  ('joyeria',  'Joyería',  249000, 2490000, 2, 15, true, 2),
  ('cadena',   'Cadena',   449000, 4490000, 5, 50, true, 3)
on conflict (id) do nothing;

-- Toda empresa nueva arranca con la tabla de precios del metal (referencia; la superadministradora la ajusta).
create or replace function public.precios_metal_iniciales()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.precios_metal (empresa_id, clave, nombre, precio_gramo, orden) values
    (new.id, 'oro24', 'Oro 24k', 509000, 1),
    (new.id, 'oro18', 'Oro 18k', 382000, 2),
    (new.id, 'oro14', 'Oro 14k', 297000, 3),
    (new.id, 'plata925', 'Plata 925', 6200, 4),
    (new.id, 'compra18', 'Compra de oro usado 18k', 305000, 5)
  on conflict do nothing;
  return new;
end $$;
revoke execute on function public.precios_metal_iniciales() from public, anon, authenticated;

drop trigger if exists empresa_precios_metal on public.empresas;
create trigger empresa_precios_metal after insert on public.empresas
  for each row execute function public.precios_metal_iniciales();

-- La instalación inicial solo es posible mientras no exista ningún dueño de la plataforma.
create or replace function public.plataforma_sin_dueno()
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.plataforma_admins);
$$;
revoke execute on function public.plataforma_sin_dueno() from public, anon, authenticated;
