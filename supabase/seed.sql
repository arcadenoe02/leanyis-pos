-- Datos iniciales: planes y la empresa Leanyis con sus dos sedes.
insert into public.planes (id, nombre, precio_mensual, precio_anual, max_sedes, max_usuarios, tienda_en_linea, orden) values
  ('esencial', 'Esencial', 149000, 1490000, 1, 5, false, 1),
  ('joyeria',  'Joyería',  249000, 2490000, 2, 15, true, 2),
  ('cadena',   'Cadena',   449000, 4490000, 5, 50, true, 3)
on conflict (id) do nothing;

insert into public.empresas (id, nombre, slug, whatsapp)
values ('00000000-0000-4000-8000-000000000001', 'Leanyis Jewelry', 'leanyis', null)
on conflict (id) do nothing;

insert into public.suscripciones (empresa_id, plan_id, pagado_hasta)
values ('00000000-0000-4000-8000-000000000001', 'joyeria', ((now() at time zone 'America/Bogota')::date + 30))
on conflict (empresa_id) do nothing;

insert into public.sedes (id, empresa_id, nombre, ciudad) values
  ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-000000000001', 'Sede Principal', null),
  ('00000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-000000000001', 'Sede 2', null)
on conflict (id) do nothing;

-- Precio del metal por gramo (referencia, la superadministradora lo actualiza)
insert into public.precios_metal (empresa_id, clave, nombre, precio_gramo, orden) values
  ('00000000-0000-4000-8000-000000000001', 'oro24', 'Oro 24k', 509000, 1),
  ('00000000-0000-4000-8000-000000000001', 'oro18', 'Oro 18k', 382000, 2),
  ('00000000-0000-4000-8000-000000000001', 'oro14', 'Oro 14k', 297000, 3),
  ('00000000-0000-4000-8000-000000000001', 'plata925', 'Plata 925', 6200, 4),
  ('00000000-0000-4000-8000-000000000001', 'compra18', 'Compra de oro usado 18k', 305000, 5)
on conflict do nothing;
