-- Permisos explícitos de ejecución de funciones.
-- En producción, /instalar falló con "42501 permission denied for function plataforma_sin_dueno":
-- al quitar el permiso a PUBLIC, la llave de servicio también lo perdió. Además, los proyectos
-- nuevos de Supabase pueden no otorgar permisos automáticos, así que se otorgan aquí de forma explícita.

-- El servidor (llave de servicio) puede ejecutar todo.
grant execute on all functions in schema public to service_role;
-- Usuarios con sesión: todas las funciones de la app (cada una valida permisos y RLS por dentro)...
grant execute on all functions in schema public to authenticated;
-- ...menos las internas, que solo se usan desde otras funciones o desde el servidor.
revoke execute on function public.siguiente_consecutivo(uuid, text) from authenticated;
revoke execute on function public.calcular_extra(uuid) from authenticated;
revoke execute on function public.precios_metal_iniciales() from authenticated;
revoke execute on function public.plataforma_sin_dueno() from authenticated;

alter default privileges in schema public grant execute on functions to service_role, authenticated;
