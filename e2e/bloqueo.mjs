import { chromium } from "playwright";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
const B = "http://localhost:3000", out = "./e2e/capturas";
const sql = (q) => execSync(`psql "$DATABASE_URL" -Atc "${q}"`).toString().trim();
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
async function login(email, pass, w = 1440, h = 1000) {
  const p = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
  await p.goto(B + "/login"); await p.fill("input[name=email]", email); await p.fill("input[name=password]", pass);
  await Promise.all([p.waitForURL(/inicio/), p.click("button[type=submit]")]); await p.waitForTimeout(1500); return p;
}
sql("update suscripciones set pagado_hasta = (now() at time zone 'America/Bogota')::date + 3");
let p = await login("duena@leanyis.test", "Prueba-Leanyis-1");
console.log("por vencer:", await p.textContent("main [role=status]")); await p.screenshot({ path: `${out}/11-por-vencer.png` });
sql("update suscripciones set pagado_hasta = (now() at time zone 'America/Bogota')::date - 9");
await p.goto(B + "/ajustes/sedes"); await p.waitForTimeout(1200);
console.log("solo lectura:", await p.textContent("main [role=alert]"));
console.log("boton crear sede deshabilitado:", await p.isDisabled("text=Crear sede"));
await p.screenshot({ path: `${out}/12-solo-lectura.png` });
console.log("acciones rápidas ocultas:", (await p.$('button[aria-label="Acciones rápidas"]')) === null);
const exp = await p.request.get(B + "/api/exportar"); console.log("exportar en solo lectura:", exp.status());
const a = await login("asesor@leanyis.test", "Prueba-Asesor-1");
console.log("asesor ve:", await a.textContent("main [role=alert]"));
// webhook de Wompi firmado
const tx = { id: "tx-123", status: "APPROVED", amount_in_cents: 24900000, reference: "LNY.00000000-0000-4000-8000-000000000001.1.1", currency: "COP" };
const ts = Math.floor(Date.now() / 1000);
const checksum = createHash("sha256").update(tx.id + tx.status + tx.amount_in_cents + ts + "test_events_local").digest("hex");
const body = { event: "transaction.updated", data: { transaction: tx }, signature: { properties: ["transaction.id", "transaction.status", "transaction.amount_in_cents"], checksum }, timestamp: ts, sent_at: new Date().toISOString() };
const bad = await fetch(B + "/api/webhooks/wompi", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, signature: { ...body.signature, checksum: "0".repeat(64) } }) });
console.log("webhook firma falsa:", bad.status);
for (let i = 0; i < 2; i++) { const r = await fetch(B + "/api/webhooks/wompi", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); console.log("webhook válido:", r.status, await r.text()); }
console.log("pagos:", sql("select count(*) from pagos_suscripcion"), "estado:", sql("select estado_de_suscripcion('00000000-0000-4000-8000-000000000001')"));
await p.goto(B + "/ajustes/suscripcion"); await p.waitForTimeout(1200); await p.screenshot({ path: `${out}/13-reactivada.png` });
await browser.close();
