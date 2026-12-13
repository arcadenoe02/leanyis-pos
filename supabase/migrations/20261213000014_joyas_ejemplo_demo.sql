-- Joyas de ejemplo para la empresa demo: imágenes ilustradas (public/demo/*.svg) y más piezas
-- en cada vitrina de la tienda. Solo toca la empresa demo.

-- Imágenes y descripciones de las 8 piezas existentes
update public.productos p set fotos = array[v.foto], descripcion = coalesce(p.descripcion, v.descr)
from (values
  ('00000000-0000-4000-8000-00000000de01'::uuid, '/demo/anillo-solitario-esmeralda.svg', 'Esmeralda colombiana talla esmeralda en montura de cuatro garras, oro amarillo 18k.'),
  ('00000000-0000-4000-8000-00000000de02', '/demo/cadena-cartier.svg', 'Tejido cartier clásico en oro 18k, cierre de mosquetón reforzado.'),
  ('00000000-0000-4000-8000-00000000de03', '/demo/argollas-oro.svg', 'Par de argollas media caña en oro 18k, acabado brillante. Grabado interno incluido.'),
  ('00000000-0000-4000-8000-00000000de04', '/demo/topos-esmeralda.svg', 'Topos con esmeraldas talla esmeralda engastadas en oro 18k, cierre de presión.'),
  ('00000000-0000-4000-8000-00000000de05', '/demo/pulsera-eslabon-plata.svg', 'Eslabón grueso en plata 925 con baño de rodio para que no se oscurezca.'),
  ('00000000-0000-4000-8000-00000000de06', '/demo/dije-corazon.svg', 'Corazón en oro laminado, ideal para regalo. Incluye argolla para cadena.'),
  ('00000000-0000-4000-8000-00000000de07', '/demo/esmeralda-suelta.svg', 'Esmeralda de Muzo, talla esmeralda, color verde intenso. Con certificado gemológico.'),
  ('00000000-0000-4000-8000-00000000de08', '/demo/anillo-plata-circon.svg', 'Solitario en plata 925 con circón brillante, perfecto para el día a día.')
) as v(id, foto, descr)
where p.id = v.id and p.empresa_id = '00000000-0000-4000-8000-0000000000d0';

-- Piezas nuevas
insert into public.productos (id, empresa_id, codigo, nombre, descripcion, material, tipo, kilataje, peso_gramos, piedra, quilates, precio, costo, garantia_meses, fotos, publicado_tienda) values
  ('00000000-0000-4000-8000-00000000de09', '00000000-0000-4000-8000-0000000000d0', 'DEMO-0009', 'Media alianza oro rosa', 'Nueve brillantes en oro rosa 18k. Para aniversarios o para combinar con tu solitario.', 'oro', 'Anillo', '18k', 2.80, 'Diamante', 0.18, 2650000, 1700000, 12, array['/demo/media-alianza-oro-rosa.svg'], true),
  ('00000000-0000-4000-8000-00000000de10', '00000000-0000-4000-8000-0000000000d0', 'DEMO-0010', 'Anillo sello con inicial', 'Sello en oro 18k con la inicial grabada a mano que elijas.', 'oro', 'Anillo', '18k', 6.50, null, null, 2380000, 1600000, 12, array['/demo/anillo-sello-oro.svg'], true),
  ('00000000-0000-4000-8000-00000000de11', '00000000-0000-4000-8000-0000000000d0', 'DEMO-0011', 'Argollas oro blanco y amarillo', 'Par bicolor: una en oro blanco con brillantes y otra en oro amarillo 18k.', 'oro', 'Argolla', '18k', 8.60, 'Diamante', 0.12, 3890000, 2650000, 12, array['/demo/argollas-oro-blanco.svg'], true),
  ('00000000-0000-4000-8000-00000000de12', '00000000-0000-4000-8000-0000000000d0', 'DEMO-0012', 'Cadena tejida plata 45 cm', 'Tejido fino en plata 925, liviana y resistente.', 'plata', 'Cadena', '925', 6.20, null, null, 145000, 62000, 6, array['/demo/cadena-plata-tejida.svg'], true),
  ('00000000-0000-4000-8000-00000000de13', '00000000-0000-4000-8000-0000000000d0', 'DEMO-0013', 'Collar gota de esmeralda', 'Esmeralda en gota con bisel de oro 18k sobre cadena veneciana de 42 cm.', 'oro', 'Collar', '18k', 4.10, 'Esmeralda', 0.65, 3980000, 2500000, 12, array['/demo/collar-esmeralda-gota.svg'], true),
  ('00000000-0000-4000-8000-00000000de14', '00000000-0000-4000-8000-0000000000d0', 'DEMO-0014', 'Dije cruz con esmeraldas', 'Cruz en oro 18k con seis esmeraldas colombianas.', 'oro', 'Dije', '18k', 2.40, 'Esmeralda', 0.30, 1450000, 920000, 12, array['/demo/dije-cruz-esmeraldas.svg'], true),
  ('00000000-0000-4000-8000-00000000de15', '00000000-0000-4000-8000-0000000000d0', 'DEMO-0015', 'Aretes largos esmeralda oval', 'Esmeraldas ovaladas colgantes con brillante, montadas en oro 18k.', 'oro', 'Aretes', '18k', 3.20, 'Esmeralda', 1.10, 4650000, 3000000, 12, array['/demo/aretes-largos-esmeralda.svg'], true),
  ('00000000-0000-4000-8000-00000000de16', '00000000-0000-4000-8000-0000000000d0', 'DEMO-0016', 'Topos de perla', 'Perlas cultivadas de 8 mm con poste en plata 925.', 'plata', 'Topos', '925', 1.80, 'Perla', null, 165000, 70000, 6, array['/demo/topos-perla.svg'], true),
  ('00000000-0000-4000-8000-00000000de17', '00000000-0000-4000-8000-0000000000d0', 'DEMO-0017', 'Esclava oro con esmeralda', 'Esclava rígida en oro 18k con una esmeralda engastada al centro.', 'oro', 'Pulsera', '18k', 11.50, 'Esmeralda', 0.25, 4980000, 3400000, 12, array['/demo/esclava-oro.svg'], true),
  ('00000000-0000-4000-8000-00000000de18', '00000000-0000-4000-8000-0000000000d0', 'DEMO-0018', 'Pulsera tenis plata y circones', 'Línea de circones brillantes en plata 925, cierre de seguridad.', 'plata', 'Pulsera', '925', 9.00, 'Circón', null, 289000, 130000, 6, array['/demo/pulsera-tenis.svg'], true),
  ('00000000-0000-4000-8000-00000000de19', '00000000-0000-4000-8000-0000000000d0', 'DEMO-0019', 'Esmeralda oval 2,1 ct', 'Esmeralda oval de Chivor, verde azulado, ideal para un anillo de compromiso.', 'esmeralda', 'Gema suelta', null, null, 'Esmeralda', 2.10, 7800000, 5200000, 0, array['/demo/esmeralda-oval.svg'], true),
  ('00000000-0000-4000-8000-00000000de20', '00000000-0000-4000-8000-0000000000d0', 'DEMO-0020', 'Reloj dorado esfera verde', 'Reloj de cuarzo con caja dorada y esfera verde esmeralda, correa de acero.', 'otro', 'Reloj', null, null, null, null, 890000, 520000, 12, array['/demo/reloj-oro.svg'], true)
on conflict (id) do nothing;

-- Stock de las piezas nuevas (solo si aún no tienen movimientos)
insert into public.movimientos_inventario (empresa_id, producto_id, sede_id, cantidad, tipo, nota)
select '00000000-0000-4000-8000-0000000000d0', s.producto, s.sede, s.n, 'entrada', 'Stock de demostración'
from (values
  ('00000000-0000-4000-8000-00000000de09'::uuid, '00000000-0000-4000-8000-0000000000d1'::uuid, 2),
  ('00000000-0000-4000-8000-00000000de10', '00000000-0000-4000-8000-0000000000d2', 2),
  ('00000000-0000-4000-8000-00000000de11', '00000000-0000-4000-8000-0000000000d1', 3),
  ('00000000-0000-4000-8000-00000000de12', '00000000-0000-4000-8000-0000000000d2', 6),
  ('00000000-0000-4000-8000-00000000de13', '00000000-0000-4000-8000-0000000000d1', 1),
  ('00000000-0000-4000-8000-00000000de14', '00000000-0000-4000-8000-0000000000d1', 3),
  ('00000000-0000-4000-8000-00000000de15', '00000000-0000-4000-8000-0000000000d2', 1),
  ('00000000-0000-4000-8000-00000000de16', '00000000-0000-4000-8000-0000000000d2', 8),
  ('00000000-0000-4000-8000-00000000de17', '00000000-0000-4000-8000-0000000000d1', 1),
  ('00000000-0000-4000-8000-00000000de18', '00000000-0000-4000-8000-0000000000d1', 4),
  ('00000000-0000-4000-8000-00000000de19', '00000000-0000-4000-8000-0000000000d1', 1),
  ('00000000-0000-4000-8000-00000000de20', '00000000-0000-4000-8000-0000000000d2', 3)
) as s(producto, sede, n)
join public.productos p on p.id = s.producto
where not exists (select 1 from public.movimientos_inventario m where m.producto_id = s.producto);

-- Todo el catálogo demo publicado en la tienda
update public.productos set publicado_tienda = true where empresa_id = '00000000-0000-4000-8000-0000000000d0';
