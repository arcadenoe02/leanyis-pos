-- Invitaciones a la demo: el dueño de la plataforma crea un enlace secreto con vencimiento.
-- Quien lo abre elige un carné y entra a "Joyería Demo" con una cuenta de invitado por rol.
-- Solo el servidor (llave de servicio) lee estas tablas.

create table if not exists public.invitaciones_demo (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  nombre text not null,
  expira_at timestamptz not null,
  revocada boolean not null default false,
  usos integer not null default 0,
  ultimo_uso timestamptz,
  created_at timestamptz not null default now()
);
alter table public.invitaciones_demo enable row level security;

create table if not exists public.demo_invitados (
  rol public.rol_usuario primary key,
  user_id uuid not null unique references auth.users (id) on delete cascade
);
alter table public.demo_invitados enable row level security;
