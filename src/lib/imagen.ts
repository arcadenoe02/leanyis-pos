/** Reduce una imagen en el navegador (lado mayor ≤ max px, WebP) para que suba rápido y pese poco. */
export async function reducirImagen(archivo: File, max = 1600, calidad = 0.86): Promise<File> {
  const bmp = await createImageBitmap(archivo);
  const escala = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(bmp.width * escala);
  lienzo.height = Math.round(bmp.height * escala);
  lienzo.getContext("2d")!.drawImage(bmp, 0, 0, lienzo.width, lienzo.height);
  const blob = await new Promise<Blob>((ok, mal) => lienzo.toBlob((b) => (b ? ok(b) : mal(new Error("No se pudo procesar la imagen"))), "image/webp", calidad));
  return new File([blob], "imagen.webp", { type: "image/webp" });
}
