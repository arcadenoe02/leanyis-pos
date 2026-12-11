import "server-only";
import QRCode from "qrcode";

/** SVG del código QR de una pieza. El QR guarda solo el código alfanumérico. */
export async function qrSvg(codigo: string, oscuro = "#1A1D1C") {
  return QRCode.toString(codigo, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: oscuro, light: "#0000" } });
}
