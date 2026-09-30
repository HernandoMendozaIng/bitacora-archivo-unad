import { createContext, useContext } from "react";
import type { Modo } from "@bitacora/core";

// El desarrollador cambia de vista (monitor, RyC, director) desde su
// perfil; para los demas el modo es fijo y no hay selector.
export interface ModoApp {
  modo: Modo;
  puedeCambiar: boolean;
  cambiar: (modo: Modo) => void;
}

export const ContextoModo = createContext<ModoApp>({ modo: "monitor", puedeCambiar: false, cambiar: () => {} });

export const useModo = () => useContext(ContextoModo);

const LLAVE = "bitacora.modo";

export function modoGuardado(): Modo {
  try {
    const m = localStorage.getItem(LLAVE);
    return m === "ryc" || m === "director" ? m : "monitor";
  } catch {
    return "monitor";
  }
}

export function guardarModo(modo: Modo) {
  try {
    localStorage.setItem(LLAVE, modo);
  } catch {
    // Sin almacenamiento (modo privado): el modo dura solo esta sesion.
  }
}
