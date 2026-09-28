// La imagen de firma es la de Hernando, y solo su informe la lleva; los
// demás monitores firman con su nombre y tipología. Comparo contra el
// SHA-256 de su cédula para no dejar la cédula escrita en el repositorio.
const FIRMANTES = ["81521d288c9bb66a4e3e37715bfe0e51919cef7ee4292829681da08a8ce8453f"];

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
