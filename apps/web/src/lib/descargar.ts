// Descarga un archivo en el navegador: crea un enlace invisible y lo pulsa.
// Recibe una direccion (data URL) o el contenido (Blob).
export function descargar(contenido: string | Blob, nombre: string) {
  const href = typeof contenido === "string" ? contenido : URL.createObjectURL(contenido);
  const enlace = document.createElement("a");
  enlace.download = nombre;
  enlace.href = href;
  enlace.click();
  // La direccion temporal de un Blob se libera despues de un minuto: en el
  // iPhone el archivo se abre primero en una vista previa y la necesita.
  if (typeof contenido !== "string") setTimeout(() => URL.revokeObjectURL(href), 60_000);
}
