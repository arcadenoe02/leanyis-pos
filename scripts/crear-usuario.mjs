// Crea un usuario con acceso. Uso:
//   node --env-file=.env.local scripts/crear-usuario.mjs <correo> <contraseña> <nombre> <rol|plataforma> [empresa_id]
// rol: superadmin | admin | asesor | contador. "plataforma" crea al dueño del sistema (tú).
import { createClient } from "@supabase/supabase-js";

const [email, password, nombre, rol, empresa = "00000000-0000-4000-8000-000000000001"] = process.argv.slice(2);
if (!email || !password || !nombre || !rol) {
  console.error("Uso: node --env-file=.env.local scripts/crear-usuario.mjs <correo> <contraseña> <nombre> <rol|plataforma> [empresa_id]");
  process.exit(1);
}
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
if (error) { console.error(error.message); process.exit(1); }
const id = data.user.id;
const r = rol === "plataforma"
  ? await db.from("plataforma_admins").insert({ user_id: id })
  : await db.from("perfiles").insert({ id, empresa_id: empresa, nombre, rol });
if (r.error) { await db.auth.admin.deleteUser(id); console.error(r.error.message); process.exit(1); }
console.log(`Listo: ${email} (${rol})`);
