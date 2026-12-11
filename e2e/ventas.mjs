import { chromium } from "playwright";
const B = "http://localhost:3000", out = "./e2e/capturas";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const errors = [];
async function login(email, pass, w = 1440, h = 1000) {
  const p = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
  p.on("pageerror", (e) => errors.push(`${email}: ${e.message}`));
  p.on("console", (m) => m.type() === "error" && !m.text().includes("camera") && errors.push(`${email} console: ${m.text()}`));
  await p.goto(B + "/login"); await p.fill("input[name=email]", email); await p.fill("input[name=password]", pass);
  await Promise.all([p.waitForURL(/inicio/), p.click("button[type=submit]")]); return p;
}
const shot = async (p, n, full = false) => { await p.waitForTimeout(900); await p.screenshot({ path: `${out}/${n}.png`, fullPage: full }); console.log("shot", n); };
const st = async (p) => (await p.locator("main [role=status], main [role=alert]").allTextContents()).join(" | ");

const sa = await login("duena@leanyis.test", "Prueba-Leanyis-1");
// Crear 3 piezas
const piezas = [
  { nombre: "Solitario esmeralda", material: "oro", tipo: "Anillo", kilataje: "18k", peso: "3.2", precio: "2850000", n: "2" },
  { nombre: "Cadena cartier 45 cm", material: "oro", tipo: "Cadena", kilataje: "18k", peso: "6.1", precio: "2330000", n: "3" },
  { nombre: "Dije mantis", material: "laminado", tipo: "Dije", kilataje: "", peso: "", precio: "89000", n: "10" },
];
for (const x of piezas) {
  await sa.goto(B + "/inventario/nuevo");
  await sa.fill("main input[name=nombre]", x.nombre);
  await sa.selectOption("main select[name=material]", x.material);
  await sa.fill("main input[name=tipo]", x.tipo);
  await sa.fill("main input[name=kilataje]", x.kilataje);
  if (x.peso) await sa.fill("main input[name=peso_gramos]", x.peso);
  await sa.fill("main input[name=precio]", x.precio);
  await sa.fill("main input[name=stock_inicial]", x.n);
  await Promise.all([sa.waitForURL(/inventario\/[0-9a-f-]{36}/), sa.click("main button[type=submit]:has-text('Crear pieza')")]);
}
console.log("pieza creada:", await st(sa));
const codigo = (await sa.locator("main .font-mono").first().textContent()).trim();
console.log("código:", codigo);
// traslado 4 dijes a Sede 2
await sa.selectOption("main select[name=tipo]", "traslado");
await sa.selectOption("main select[name=destino_id]", { label: "Sede 2" });
await sa.fill("main input[name=cantidad]", "4");
await sa.click("main button:has-text('Registrar movimiento')"); await sa.waitForTimeout(1500);
console.log("traslado:", await st(sa));
await shot(sa, "20-pieza-detalle");
await sa.goto(B + "/inventario"); await shot(sa, "21-inventario");

// Vender
await sa.goto(B + "/vender");
await sa.click("main button:has-text('Abrir caja')"); await sa.waitForTimeout(1500);
await sa.reload();
await sa.fill("input[aria-label='Buscar pieza o escanear código']", codigo); await sa.press("input[aria-label='Buscar pieza o escanear código']", "Enter");
await sa.click("main button:has-text('Solitario esmeralda')");
const monto = sa.locator("input[aria-label=Monto]").first();
await monto.click(); await monto.fill("2000000");
await sa.fill("input[aria-label='Recibido en efectivo']", "2000000");
await sa.click("text=+ Agregar otro medio de pago");
await sa.selectOption("select[aria-label='Medio de pago'] >> nth=1", "nequi");
const m2 = sa.locator("input[aria-label=Monto]").nth(1); await m2.click();
await shot(sa, "22-vender-carrito");
await sa.click("main button:has-text('Cobrar')"); await sa.waitForSelector("text=Venta registrada");
console.log("venta:", await sa.locator("main .font-mono").first().textContent());
await shot(sa, "23-venta-ok");
const [recibo] = await Promise.all([sa.context().waitForEvent("page"), sa.click("text=Imprimir comprobante")]);
await recibo.waitForLoadState(); await recibo.setViewportSize({ width: 500, height: 900 }); await shot(recibo, "24-recibo", true); await recibo.close();

// Separe con cliente nuevo
await sa.click("main button:has-text('Nueva venta')");
await sa.click("main button:has-text('Cadena cartier')");
await sa.click("main button:has-text('Plan separe')");
await sa.click("main button:has-text('+ Nuevo')");
await sa.fill("input[aria-label=nombre]", "Paola Castaño"); await sa.fill("input[aria-label=documento]", "52123456"); await sa.fill("input[aria-label=telefono]", "3001234567");
await sa.click("main button:has-text('Guardar cliente')"); await sa.waitForTimeout(1000);
const m3 = sa.locator("input[aria-label=Monto]").first(); await m3.click();
await shot(sa, "25-separe-nuevo");
await sa.click("main button:has-text('Crear separe')"); await sa.waitForSelector("text=Separe creado");
console.log("separe:", await sa.locator("main .font-mono").first().textContent());
await sa.goto(B + "/separe"); await shot(sa, "26-separes");
await sa.click("main table a"); await sa.waitForURL(/separe\/[0-9a-f-]{36}/);
await sa.fill("main input[name=monto]", "500000"); await sa.click("main button:has-text('Registrar abono')"); await sa.waitForTimeout(1500);
console.log("abono:", await st(sa));
await shot(sa, "27-separe-detalle");

// Asesor (Sede Principal) vende un dije
const as = await login("asesor@leanyis.test", "Prueba-Asesor-1", 390, 844);
await as.goto(B + "/vender"); await as.waitForTimeout(800);
await as.click("main button:has-text('Dije mantis')");
await as.locator("input[aria-label=Monto]").first().click();
await as.click("main button:has-text('Cobrar')"); await as.waitForSelector("text=Venta registrada");
console.log("asesor vendió:", await as.locator("main .font-mono").first().textContent());
await as.click("main button:has-text('Nueva venta')"); await shot(as, "28-vender-movil");

// Caja
await sa.goto(B + "/caja"); await shot(sa, "29-caja");
await sa.fill("main input[name=contado]", "2389000"); await sa.click("main button:has-text('Cerrar caja')"); await sa.waitForTimeout(1500);
console.log("cierre:", await st(sa));
await sa.goto(B + "/inicio"); await sa.click('button[aria-label^="Apagar"]'); await shot(sa, "30-inicio-oscuro-datos");
await sa.goto(B + "/vender"); await shot(sa, "31-vender-caja-cerrada-oscuro");
await sa.click('button[aria-label^="Encender"]');
console.log("ERRORES:", errors.length ? errors : "ninguno");
await browser.close();
