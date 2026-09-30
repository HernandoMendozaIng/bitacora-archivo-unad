// Utilidades de texto que se usan en varias partes de la app.

// "hola mundo" -> "Hola mundo"
export function mayuscula(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

// "Álvarez" -> "Alvarez". Letra por letra, para que el texto quede del
// mismo largo (el dictado usa las posiciones para cortar el texto).
export function sinTildes(texto: string): string {
  return [...texto].map((c) => c.normalize("NFD").replace(/[\u0300-\u036f]/g, "")).join("");
}

// Para comparar al buscar: sin tildes, en minusculas y sin espacios de
// sobra. Asi "alvarez" encuentra a "ÁLVAREZ".
export function paraBuscar(texto: string): string {
  return sinTildes(texto).toLowerCase().replace(/\s+/g, " ").trim();
}

// Un texto convertido en nombre de archivo: "María Pérez" -> "maria-perez".
export function nombreArchivo(texto: string): string {
  return paraBuscar(texto).replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}
