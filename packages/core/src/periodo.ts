import type { TipoPeriodo } from "./types";
import { claveLunes, finDeMes, mesLargo, rangoLargo, sumarDias } from "./date";

// Cada periodo se identifica por su primer dia:
// - semanal: el lunes (la semana de trabajo va de lunes a sabado)
// - quincenal: el 1 o el 16 del mes, como las quincenas de pago
// - mensual: el 1 del mes
export function inicioPeriodo(tipo: TipoPeriodo, fecha: string): string {
  if (tipo === "semanal") return claveLunes(fecha);
  const mes = fecha.slice(0, 8);
  if (tipo === "quincenal") return Number(fecha.slice(8)) <= 15 ? `${mes}01` : `${mes}16`;
  return `${mes}01`;
}

// El primer dia del periodo que sigue (la otra semana, quincena o mes).
export function siguientePeriodo(tipo: TipoPeriodo, desde: string): string {
  if (tipo === "semanal") return sumarDias(desde, 7);
  if (tipo === "quincenal" && desde.endsWith("-01")) return `${desde.slice(0, 8)}16`;
  return sumarDias(finDeMes(desde), 1);
}

// El ultimo dia que cae dentro del periodo (el domingo, en las semanas).
// Es el corte para decidir que caja se cerro dentro y cual sigue abierta.
export function cierrePeriodo(tipo: TipoPeriodo, desde: string): string {
  return sumarDias(siguientePeriodo(tipo, desde), -1);
}

// El ultimo dia que se escribe en el informe: en la semana es el sabado,
// porque los domingos no archivamos.
export function finPeriodo(tipo: TipoPeriodo, desde: string): string {
  return tipo === "semanal" ? sumarDias(desde, 5) : cierrePeriodo(tipo, desde);
}

const NOMBRES: Record<TipoPeriodo, { nombre: string; articulo: string }> = {
  semanal: { nombre: "semana", articulo: "la" },
  quincenal: { nombre: "quincena", articulo: "la" },
  mensual: { nombre: "mes", articulo: "el" },
};

// "semana", "quincena" o "mes".
export function nombrePeriodo(tipo: TipoPeriodo): string {
  return NOMBRES[tipo].nombre;
}

// "la semana del 21 al 26 de septiembre de 2026", "la quincena del 1 al 15
// de septiembre de 2026", "el mes de septiembre de 2026".
export function descripcionPeriodo(tipo: TipoPeriodo, desde: string, conArticulo = true): string {
  const { nombre, articulo } = NOMBRES[tipo];
  const cuerpo =
    tipo === "mensual" ? `${nombre} de ${mesLargo(desde)}` : `${nombre} del ${rangoLargo(desde, finPeriodo(tipo, desde))}`;
  return conArticulo ? `${articulo} ${cuerpo}` : cuerpo;
}
