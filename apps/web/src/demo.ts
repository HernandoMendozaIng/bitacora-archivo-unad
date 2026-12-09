// Version de demostracion: se compila con VITE_DEMO=1 contra un proyecto de
// Firebase aparte, lleno con datos inventados (scripts/sembrar-demo.mjs).
// Muestra la credencial demo en el ingreso y no usa la marca institucional.

export const DEMO =
  import.meta.env.VITE_DEMO === "1"
    ? { cedula: import.meta.env.VITE_DEMO_CEDULA as string, pin: import.meta.env.VITE_DEMO_PIN as string }
    : null;

export const MARCA = DEMO ? "Demostración · datos ficticios" : "Registro documental · UNAD";
