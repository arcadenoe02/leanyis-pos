-- Foto de perfil para el carné de ingreso.
alter table public.perfiles add column if not exists foto text;

-- Bucket público de fotos de perfil (solo existe en Supabase; en la base de pruebas local se omite)
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('fotos', 'fotos', true, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
    on conflict (id) do nothing;
  end if;
end $$;
