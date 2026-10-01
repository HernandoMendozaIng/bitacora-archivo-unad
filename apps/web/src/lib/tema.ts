// Tema de colores: claro, oscuro o automatico (el del equipo). Se guarda en
// este navegador y se aplica poniendo data-theme en <html>; los colores de
// cada tema estan en global.css.

export type Tema = "auto" | "claro" | "oscuro";

const LLAVE = "bitacora.tema";

export function temaGuardado(): Tema {
  try {
    const t = localStorage.getItem(LLAVE);
    return t === "claro" || t === "oscuro" ? t : "auto";
  } catch {
    return "auto";
  }
}

export function aplicarTema(tema: Tema) {
  const raiz = document.documentElement;
  if (tema === "auto") raiz.removeAttribute("data-theme");
  else raiz.setAttribute("data-theme", tema === "oscuro" ? "dark" : "light");
  try {
    if (tema === "auto") localStorage.removeItem(LLAVE);
    else localStorage.setItem(LLAVE, tema);
  } catch {
    // Sin almacenamiento (modo privado): el tema dura solo esta visita.
  }
}

// El orden en que el boton va pasando de un tema al otro.
export function siguienteTema(tema: Tema): Tema {
  return tema === "auto" ? "claro" : tema === "claro" ? "oscuro" : "auto";
}
