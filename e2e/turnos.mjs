import { chromium } from "playwright";
const B = "http://localhost:3000", out = "./e2e/capturas";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const errors = [];
async function login(email, pass, marcar = false, w = 1440, h = 1000) {
  const p = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
  p.on("pageerror", (e) => errors.push(`${email}: ${e.message}`));
  p.on("console", (m) => m.type() === "error" && errors.push(`${email} console: ${m.text()}`));
  await p.goto(B + "/login"); await p.fill("input[name=email]", email); await p.fill("input[name=password]", pass);
  if (!marcar) await p.uncheck("input[name=marcar]");
  await Promise.all([p.waitForURL(/inicio/), p.click("button[type=submit]")]); return p;
}
const shot = async (p, n, full = false) => { await p.waitForTimeout(900); await p.screenshot({ path: `${out}/${n}.png`, fullPage: full }); console.log("shot", n); };
const st = async (p) => (await p.locator("main [role=status], main [role=alert]").allTextContents()).join(" | ");
const ayer = new Date(Date.now() - 5 * 3600e3 - 86400e3).toISOString().slice(0, 10);

// 1. Asesor entra marcando llegada
const as = await login("asesor@leanyis.test", "Prueba-Asesor-1", true, 390, 844);
await as.goto(B + "/equipo");
console.log("asesor estado:", await as.locator("main").getByText(/En turno desde|Fuera de turno/).first().textContent());
await shot(as, "30-asesor-mi-turno", true);

// 2. Dueña: horario de Laura
const sa = await login("duena@leanyis.test", "Prueba-Leanyis-1");
await sa.goto(B + "/equipo?v=horarios");
await sa.click("main a:has-text('Laura Ríos')");
await sa.waitForSelector("input[name=entrada_1]");
for (let d = 1; d <= 6; d++) { await sa.fill(`input[name=entrada_${d}]`, "09:00"); await sa.fill(`input[name=salida_${d}]`, "17:00"); await sa.selectOption(`select[name=almuerzo_${d}]`, "60"); if (await sa.isChecked(`input[name=descanso_${d}]`)) await sa.uncheck(`input[name=descanso_${d}]`); }
if (!(await sa.isChecked("input[name=descanso_7]"))) await sa.check("input[name=descanso_7]");
await sa.click("main button:has-text('Guardar horario')"); await sa.waitForTimeout(1500);
console.log("horario:", await st(sa));
await shot(sa, "31-horarios");

// 3. Corrección: turno de ayer con extra
await sa.goto(B + "/equipo?v=nomina");
await sa.selectOption("main select[name=perfil_id]", { label: "Laura Ríos" });
await sa.fill("main input[name=fecha]", ayer);
await sa.fill("main input[name=entrada]", "09:00");
await sa.fill("main input[name=salida]", "19:30");
await sa.fill("main input[name=nota]", "Olvidó marcar; inventario de cierre");
await sa.click("main button:has-text('Guardar turno')"); await sa.waitForTimeout(1500);
console.log("corrección:", await st(sa));

// 4. Extras: aprobar
await sa.goto(B + "/equipo?v=extras");
await shot(sa, "32-extras-pendientes");
await sa.click("main button:has-text('Aprobar')"); await sa.waitForTimeout(1500);
console.log("historial:", (await sa.locator("main").textContent()).match(/Historial.{0,80}/)?.[0]);

// 5. Semana y nómina
await sa.goto(B + "/equipo?v=semana"); await shot(sa, "33-semana");
await sa.goto(B + "/equipo?v=hoy"); await shot(sa, "34-hoy");
await sa.goto(B + "/equipo?v=nomina"); await shot(sa, "35-nomina", true);
const csv = await sa.evaluate(async (u) => (await fetch(u)).text(), `/api/reportes/nomina?desde=${ayer.slice(0, 8)}01&hasta=${ayer}`);
console.log("CSV:\n" + csv.slice(0, 600));

// 6. Asesor marca salida
await as.goto(B + "/equipo");
await as.click("main button:has-text('Marcar salida')"); await as.waitForTimeout(1500);
console.log("salida:", await st(as));

console.log("ERRORES:", errors.length ? errors : "ninguno");
await browser.close();
