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
