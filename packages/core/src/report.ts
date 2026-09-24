import type { Caja, SemanaResumen } from "./types";
import { claveLunes, rangoLargo, sumarDias } from "./date";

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

// Semanas en las que hubo trabajo: cualquiera en la que alguna caja estuvo
// abierta, aunque no se cerrara ninguna. El informe solo deja navegar por
// estas -no tiene sentido mandarle al director una hoja en blanco.
// Devuelve los lunes de la mas reciente a la mas vieja.
export function semanasConTrabajo(cajas: Caja[], hoy: string): string[] {
  const semanas = new Set<string>();
  for (const caja of cajas) {
    if (caja.fechaInicio > hoy) continue;
    const ultima = claveLunes(caja.fechaFin ?? hoy);
    for (let lunes = claveLunes(caja.fechaInicio); lunes <= ultima; lunes = sumarDias(lunes, 7)) {
      semanas.add(lunes);
    }
  }
  return [...semanas].sort().reverse();
}

// Cajas que seguian abiertas al terminar la semana: se trabajaron en ella
// pero se reportan completas la semana en que se cierren.
export function cajasEnProceso(lunes: string, cajas: Caja[]): Caja[] {
  const sabado = sumarDias(lunes, 5);
  return cajas
    .filter((c) => c.fechaInicio <= sabado && (!c.fechaFin || claveLunes(c.fechaFin) > lunes))
    .sort((a, b) => Number(a.numero) - Number(b.numero));
}

function listaNatural(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}`;
}

function plural(n: number, uno: string, varios: string): string {
  return n === 1 ? uno : varios;
}

// El parrafo que abre el informe. Lo armo solo con lo que esta registrado
// -nada de relleno- para que el director lea en dos lineas lo que la tabla
// dice en diez.
export function parrafoSemana(
  resumen: SemanaResumen,
  enProceso: Caja[],
  esSemanaActual: boolean,
): string {
  const rango = rangoLargo(resumen.lunes, resumen.sabado);
  const partes: string[] = [];
  const n = resumen.totalCajas;

  if (n > 0) {
    const numeros = listaNatural(
      [...resumen.cajas].sort((a, b) => Number(a.numero) - Number(b.numero)).map((c) => c.numero),
    );
    const cajasTxt = n === 1 ? `la caja ${numeros}` : `${n} cajas (${numeros})`;
    let frase =
      `Durante la semana del ${rango} se culminó la revisión y organización de ${cajasTxt} ` +
      `del archivo, para un total de ${resumen.totalCarpetas} ${plural(resumen.totalCarpetas, "carpeta", "carpetas")}`;
    if (n > 1) frase += `, con un promedio de ${Math.round(resumen.totalCarpetas / n)} carpetas por caja`;
    partes.push(frase + ".");

    const anios = [...new Set(resumen.cajas.map((c) => c.anioDocumentos).filter((a): a is number => a !== null))]
      .sort()
      .map(String);
    const clases = [...new Set(resumen.cajas.map((c) => c.clasificacion).filter((c): c is string => !!c))];
    const clasesTxt = listaNatural(clases.map((c) => (c === "ACTIVA" ? "activos" : "inactivos")));
    if (anios.length && clases.length) {
      partes.push(
        `Los expedientes intervenidos corresponden a ${plural(anios.length, "la vigencia", "las vigencias")} ` +
          `${listaNatural(anios)} y se encuentran clasificados como ${clasesTxt}.`,
      );
    } else if (anios.length) {
      partes.push(`Los expedientes intervenidos corresponden a ${plural(anios.length, "la vigencia", "las vigencias")} ${listaNatural(anios)}.`);
    }
  } else {
    partes.push(
      `Durante la semana del ${rango} se avanzó en la revisión y organización del archivo; ` +
        `en este periodo no se culminaron cajas.`,
    );
  }

  if (enProceso.length) {
    const corte = esSemanaActual ? "A la fecha de este informe" : "Al cierre de la semana";
    const detalle = listaNatural(enProceso.map((c) => `${c.numero} (${c.carpetas} carpetas)`));
    partes.push(
      `${corte}, ${plural(enProceso.length, "la caja", "las cajas")} ${detalle} ` +
        `${plural(enProceso.length, "continúa", "continúan")} en proceso y se ` +
        `${plural(enProceso.length, "reportará", "reportarán")} en la semana en que se ` +
        `${plural(enProceso.length, "culmine", "culminen")}.`,
    );
  }

  return partes.join(" ");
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
