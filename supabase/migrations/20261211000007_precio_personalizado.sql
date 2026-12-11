-- Precio mensual propio por cliente (opcional). Si está vacío se usa el precio del plan.
alter table public.suscripciones
  add column if not exists precio_mensual_personalizado integer check (precio_mensual_personalizado >= 0);

-- Precio vigente de una empresa. El anual solo aplica con el precio del plan.
create or replace function public.precio_de_suscripcion(p_empresa uuid)
returns table (mensual integer, anual integer)
language sql stable security definer set search_path = public as $$
  select coalesce(s.precio_mensual_personalizado, p.precio_mensual),
         case when s.precio_mensual_personalizado is null then p.precio_anual end
  from suscripciones s join planes p on p.id = s.plan_id
  where s.empresa_id = p_empresa
    and (auth.uid() is null or p_empresa = public.mi_empresa() or public.es_plataforma_admin());
$$;
grant execute on function public.precio_de_suscripcion(uuid) to authenticated, service_role;

create or replace function public.mi_suscripcion()
returns table (estado public.estado_suscripcion, pagado_hasta date, dias_restantes integer,
               fin_gracia date, plan_id text, plan_nombre text, precio_mensual integer)
language sql stable security definer set search_path = public as $$
  select public.estado_de_suscripcion(s.empresa_id),
         s.pagado_hasta,
         (s.pagado_hasta - (now() at time zone 'America/Bogota')::date)::integer,
         s.pagado_hasta + s.dias_gracia,
         p.id, p.nombre, coalesce(s.precio_mensual_personalizado, p.precio_mensual)
  from suscripciones s join planes p on p.id = s.plan_id
  where s.empresa_id = public.mi_empresa();
$$;
