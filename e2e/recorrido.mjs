import { chromium } from "playwright";
const B = "http://localhost:3000";
const out = "./e2e/capturas";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const errors = [];
async function sesion(email, pass, w = 1440, h = 1000) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(`${email}: ${e.message}`));
  p.on("console", (m) => m.type() === "error" && errors.push(`${email} console: ${m.text()}`));
  await p.goto(B + "/login");
  await p.fill('input[name=email]', email);
  await p.fill('input[name=password]', pass);
  await Promise.all([p.waitForURL(/inicio|plataforma/), p.click('button[type=submit]')]);
  await p.waitForTimeout(1200);
  return p;
}
const shot = async (p, n) => { await p.waitForTimeout(1000); await p.screenshot({ path: `${out}/${n}.png` }); console.log("shot", n, p.url()); };

// login
{ const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage();
  await p.goto(B + "/login"); await shot(p, "01-login");
  await p.fill('input[name=email]', "duena@leanyis.test"); await p.fill('input[name=password]', "mal"); await p.click('button[type=submit]');
  await p.waitForSelector('form [role=alert]'); console.log("login malo:", await p.textContent('form [role=alert]')); }

const sa = await sesion("duena@leanyis.test", "Prueba-Leanyis-1");
await shot(sa, "02-inicio-superadmin");
await sa.click('button[aria-label="Acciones rápidas"]'); await shot(sa, "03-acciones-rapidas");
await sa.keyboard.press("Escape");
await sa.click('button[aria-label^="Apagar"]'); await shot(sa, "04-inicio-oscuro");
await sa.goto(B + "/ajustes/equipo"); await shot(sa, "05-equipo-oscuro");
// crear usuario
await sa.fill('main form input[name=nombre]', "Andrés Pérez");
await sa.fill('main form input[name=email]', "andres@leanyis.test");
await sa.selectOption('main form select[name=rol]', "admin");
await sa.click('main form button[type=submit]');
await sa.waitForSelector('main code, main [role=status]'); console.log('msg:', await sa.textContent('main [role=status]')); console.log("usuario creado, clave:", (await sa.textContent('code')).length, "caracteres");
await sa.click('button[aria-label^="Encender"]');
await sa.goto(B + "/ajustes/sedes"); await shot(sa, "06-sedes");
await sa.goto(B + "/ajustes/suscripcion"); await shot(sa, "07-suscripcion");
const r = await sa.request.get(B + "/api/exportar"); console.log("exportar:", r.status(), Object.keys(await r.json()));
const pay = await sa.request.get(B + "/api/suscripcion/pagar?ciclo=mensual", { maxRedirects: 0 }); console.log("pagar ->", pay.headers().location?.slice(0, 120));
await sa.goto(B + "/vender"); await shot(sa, "08-vender-proximo");

const as = await sesion("asesor@leanyis.test", "Prueba-Asesor-1", 390, 844);
await shot(as, "09-inicio-asesor-movil");
await as.goto(B + "/ajustes"); console.log("asesor en /ajustes ->", as.url());
const r2 = await as.request.get(B + "/api/exportar"); console.log("asesor exportar:", r2.status());

const pl = await sesion("eme@plataforma.test", "Prueba-Plataforma-1");
await shot(pl, "10-plataforma");
console.log("ERRORES:", errors.length ? errors : "ninguno");
await browser.close();
