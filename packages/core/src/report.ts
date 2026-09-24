import type { Caja, SemanaResumen } from "./types";
import { claveLunes, sumarDias } from "./date";

// Una caja cuenta completa para la semana en que la termino, no se reparte
// entre semanas aunque me haya tomado varios dias. Es la regla que uso en
// papel: el dia que cierro la caja es el dia que la reporto.
export function agruparPorSemana(cajas: Caja[]): Map<string, Caja[]> {
  const semanas = new Map<string, Caja[]>();
  for (const caja of cajas) {
    if (caja.estado !== "terminada" || !caja.fechaFin) continue;
    const clave = claveLunes(caja.fechaFin);
    const grupo = semanas.get(clave) ?? [];
    grupo.push(caja);
    semanas.set(clave, grupo);
  }
  return semanas;
}

export function resumenSemana(lunes: string, cajas: Caja[]): SemanaResumen {
  return {
    lunes,
    sabado: sumarDias(lunes, 5),
    cajas,
    totalCarpetas: cajas.reduce((s, c) => s + c.carpetas, 0),
    totalCajas: cajas.length,
  };
}

export function totalesHistoricos(cajas: Caja[]) {
  const terminadas = cajas.filter((c) => c.estado === "terminada");
  return {
    totalCarpetas: terminadas.reduce((s, c) => s + c.carpetas, 0),
    totalCajas: terminadas.length,
  };
}

// Orden del historial: la caja en curso siempre arriba, y despues las
// terminadas de la que cerre mas recientemente a la mas vieja. Si dos
// cierran el mismo dia, desempato por inicio y por numero de caja (como
// numero, no como texto, para que la 10 quede antes que la 9).
export function ordenarRecientes(cajas: Caja[]): Caja[] {
  const fechaRef = (c: Caja) => c.fechaFin ?? "9999-12-31";
  return [...cajas].sort(
    (a, b) =>
      fechaRef(b).localeCompare(fechaRef(a)) ||
      b.fechaInicio.localeCompare(a.fechaInicio) ||
      Number(b.numero) - Number(a.numero),
  );
}
