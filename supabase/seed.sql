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
