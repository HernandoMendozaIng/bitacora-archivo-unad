import { createContext, useContext } from "react";
import type { Modo } from "@bitacora/core";

// El desarrollador cambia de vista (monitor, RyC, director) desde su
// perfil; para los demas el modo es fijo y no hay selector.
export interface ModoApp {
  modo: Modo;
  puedeCambiar: boolean;
  cambiar: (modo: Modo) => void;
}

// Contexto de React: cualquier pantalla puede saber el modo actual.
export const ContextoModo = createContext<ModoApp>({ modo: "monitor", puedeCambiar: false, cambiar: () => {} });

// Atajo para leer el modo desde un componente.
export const useModo = () => useContext(ContextoModo);

const LLAVE = "bitacora.modo";

// El ultimo modo que eligio el desarrollador en este navegador.
export function modoGuardado(): Modo {
  try {
    const m = localStorage.getItem(LLAVE);
    return m === "ryc" || m === "director" ? m : "monitor";
  } catch {
    return "monitor";
  }
}

// Recuerda el modo elegido en este navegador.
export function guardarModo(modo: Modo) {
  try {
    localStorage.setItem(LLAVE, modo);
  } catch {
    // Sin almacenamiento (modo privado): el modo dura solo esta sesion.
  }
}
