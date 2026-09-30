// La firma de Hernando venia fija en /firma.png antes de que cada monitor
// pudiera cargar la suya. La primera vez que el entra con la version
// nueva, esa imagen se sube a su perfil como cualquier otra firma. Comparo
// contra el SHA-256 de su cédula para no dejar la cédula en el repositorio.
const FIRMANTES = ["81521d288c9bb66a4e3e37715bfe0e51919cef7ee4292829681da08a8ce8453f"];

// La seccion de expedientes es solo para Hernando.
export const tieneExpedientes = (cedula: string) => tieneFirma(cedula);

// Si la cedula es la de Hernando (comparando el SHA-256, no la cedula).
export async function tieneFirma(cedula: string): Promise<boolean> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(cedula));
  const hex = [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return FIRMANTES.includes(hex);
}

// Id al azar para el directorio del equipo: 16 caracteres, sin nada que
// permita volver a la cédula.
export function nuevoIdPublico(): string {
  const letras = "abcdefghijkmnpqrstuvwxyz23456789";
  return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => letras[b % letras.length]).join("");
}

export class FirmaInvalidaError extends Error {}

const ANCHO_MAX = 600;
const ALTO_MAX = 220;
const BYTES_MAX = 250_000;

// Solo acepto PNG (por la transparencia: la firma queda sobre la linea sin
// un recuadro blanco). Reviso la cabecera del archivo y no solo la
// extension, y la achico para que quepa de sobra en Firestore.
export async function prepararFirma(archivo: Blob): Promise<string> {
  const cabecera = new Uint8Array(await archivo.slice(0, 8).arrayBuffer());
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (!png.every((b, i) => cabecera[i] === b)) {
    throw new FirmaInvalidaError("La firma debe ser una imagen PNG.");
  }
  const url = URL.createObjectURL(archivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const escala = Math.min(1, ANCHO_MAX / img.naturalWidth, ALTO_MAX / img.naturalHeight);
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.max(1, Math.round(img.naturalWidth * escala));
    lienzo.height = Math.max(1, Math.round(img.naturalHeight * escala));
    lienzo.getContext("2d")!.drawImage(img, 0, 0, lienzo.width, lienzo.height);
    const dataUrl = lienzo.toDataURL("image/png");
    if (dataUrl.length > BYTES_MAX) {
      throw new FirmaInvalidaError("La imagen es demasiado pesada. Prueba recortándola solo a la firma.");
    }
    return dataUrl;
  } catch (e) {
    if (e instanceof FirmaInvalidaError) throw e;
    throw new FirmaInvalidaError("No se pudo leer la imagen. Prueba con otro archivo PNG.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
