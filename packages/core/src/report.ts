import type { AvanceGrupo, Caja, CajaBase, Clasificacion, Meta, ResumenPeriodo, TipoPeriodo } from "./types";
import { cierrePeriodo, descripcionPeriodo, finPeriodo, inicioPeriodo, nombrePeriodo, siguientePeriodo } from "./periodo";

// Una caja cuenta completa para el periodo en que la termino, no se reparte
// entre periodos aunque me haya tomado varios dias. Es la regla que uso en
// papel: el dia que cierro la caja es el dia que la reporto.
export function agruparPorPeriodo(tipo: TipoPeriodo, cajas: Caja[]): Map<string, Caja[]> {
  const periodos = new Map<string, Caja[]>();
  for (const caja of cajas) {
    if (caja.estado !== "terminada" || !caja.fechaFin) continue;
    const clave = inicioPeriodo(tipo, caja.fechaFin);
    const grupo = periodos.get(clave) ?? [];
    grupo.push(caja);
    periodos.set(clave, grupo);
  }
  return periodos;
}

// Resumen de un periodo: sus fechas, las cajas culminadas y sus totales.
export function resumenPeriodo(tipo: TipoPeriodo, desde: string, cajas: Caja[]): ResumenPeriodo {
  return {
    tipo,
    desde,
    hasta: finPeriodo(tipo, desde),
    cajas,
    totalCarpetas: cajas.reduce((s, c) => s + c.carpetas, 0),
    totalCajas: cajas.length,
  };
}

// Carpetas y cajas culminadas desde siempre (solo cajas terminadas).
export function totalesHistoricos(cajas: Caja[]) {
  const terminadas = cajas.filter((c) => c.estado === "terminada");
  return {
    totalCarpetas: terminadas.reduce((s, c) => s + c.carpetas, 0),
    totalCajas: terminadas.length,
  };
}

// Periodos en los que hubo trabajo: cualquiera en el que alguna caja estuvo
// abierta, aunque no se cerrara ninguna. El informe solo deja navegar por
// estos -no tiene sentido mandarle al director una hoja en blanco.
// Devuelve el primer dia de cada uno, del mas reciente al mas viejo.
export function periodosConTrabajo(tipo: TipoPeriodo, cajas: CajaBase[], hoy: string): string[] {
  const periodos = new Set<string>();
  for (const caja of cajas) {
    if (caja.fechaInicio > hoy) continue;
    const ultimo = inicioPeriodo(tipo, caja.fechaFin ?? hoy);
    for (let desde = inicioPeriodo(tipo, caja.fechaInicio); desde <= ultimo; desde = siguientePeriodo(tipo, desde)) {
      periodos.add(desde);
    }
  }
  return [...periodos].sort().reverse();
}

// Cajas que seguian abiertas al terminar el periodo: se trabajaron en el
// pero se reportan completas en el periodo en que se cierren.
export function cajasEnProceso<T extends CajaBase>(tipo: TipoPeriodo, desde: string, cajas: T[]): T[] {
  const cierre = cierrePeriodo(tipo, desde);
  return cajas
    .filter((c) => c.fechaInicio <= cierre && (!c.fechaFin || c.fechaFin > cierre))
    .sort((a, b) => Number(a.numero) - Number(b.numero));
}

// Un grupo de trabajo: una vigencia (año de los documentos) y una clasificacion.
export interface Grupo {
  anio: number;
  clasificacion: Clasificacion;
}

// Si el texto es una clasificacion valida (ACTIVA o INACTIVA).
export function esClasificacion(c: string | null | undefined): c is Clasificacion {
  return c === "ACTIVA" || c === "INACTIVA";
}

// Id de documento para una caja nueva: "3_2021_INACTIVA". La caja 3 de
// 2021 inactiva y la caja 3 de 2022 activa son cajas distintas.
export function idCaja(numero: string, anio: number | null, clasificacion: string | null): string {
  return anio !== null && clasificacion ? `${numero}_${anio}_${clasificacion}` : numero;
}

// Dos cajas son la misma si coinciden numero, año y clasificacion.
export function mismaCaja(a: CajaBase, b: CajaBase): boolean {
  return a.numero === b.numero && a.anioDocumentos === b.anioDocumentos && a.clasificacion === b.clasificacion;
}

// Texto unico para un grupo, sirve como llave: "2021-INACTIVA".
export function claveGrupo(g: Grupo): string {
  return `${g.anio}-${g.clasificacion}`;
}

// Si una caja pertenece al grupo (mismo año y clasificacion).
export function enGrupo(c: CajaBase, g: Grupo): boolean {
  return c.anioDocumentos === g.anio && c.clasificacion === g.clasificacion;
}

// "2021 · Inactiva"
export function nombreGrupo(g: Grupo): string {
  return `${g.anio} · ${g.clasificacion === "ACTIVA" ? "Activa" : "Inactiva"}`;
}

// Los grupos (vigencia + clasificacion) en los que trabajo: los de mis
// cajas y los de mis metas, aunque todavia no haya abierto caja de alguno.
// Del año mas nuevo al mas viejo. Las cajas sin año no cuentan para ninguno.
export function gruposTrabajados(cajas: CajaBase[], metas: Meta[] = []): Grupo[] {
  const grupos = new Map<string, Grupo>();
  const agregar = (anio: number | null, clasificacion: string | null) => {
    if (anio === null || !esClasificacion(clasificacion)) return;
    const g = { anio, clasificacion };
    grupos.set(claveGrupo(g), g);
  };
  for (const c of cajas) agregar(c.anioDocumentos, c.clasificacion);
  for (const m of metas) agregar(m.anio, m.clasificacion);
  return [...grupos.values()].sort((a, b) => b.anio - a.anio || a.clasificacion.localeCompare(b.clasificacion));
}

// Cuantas cajas le asignaron a alguien en ese grupo (null si no hay meta).
export function metaDe(metas: Meta[], g: Grupo): number | null {
  return metas.find((m) => m.anio === g.anio && m.clasificacion === g.clasificacion)?.cajas ?? null;
}

// El porcentaje se redondea hacia abajo: 12 de 13 es 92 %, y no quiero que
// 99,6 % se lea como 100 % cuando todavia falta una caja.
export function porcentaje(culminadas: number, asignadas: number | null): number | null {
  return asignadas ? Math.floor((culminadas / asignadas) * 100) : null;
}

// Cuantas cajas de cada grupo llevo culminadas frente a las que me
// asignaron. Con "hasta" cuento solo lo que estaba cerrado a esa fecha,
// para que un informe viejo muestre el avance que habia en ese momento.
export function avancePorGrupo(
  cajas: CajaBase[],
  metas: Meta[],
  grupos: Grupo[] = gruposTrabajados(cajas, metas),
  hasta = "9999-12-31",
): AvanceGrupo[] {
  return grupos.map((g) => {
    const delGrupo = cajas.filter((c) => enGrupo(c, g) && c.fechaInicio <= hasta);
    const culminadas = delGrupo.filter((c) => c.fechaFin && c.fechaFin <= hasta).length;
    const asignadas = metaDe(metas, g);
    return {
      ...g,
      asignadas,
      culminadas,
      enCurso: delGrupo.length - culminadas,
      porcentaje: porcentaje(culminadas, asignadas),
    };
  });
}

// ["a", "b", "c"] -> "a, b y c", como se escribe en un informe.
export function listaNatural(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}`;
}

// Elige la palabra en singular o plural segun el numero.
export function plural(n: number, uno: string, varios: string): string {
  return n === 1 ? uno : varios;
}

// El parrafo que abre el informe. Lo armo solo con lo que esta registrado
// -nada de relleno- para que el director lea en dos lineas lo que la tabla
// dice en diez.
export function parrafoPeriodo(
  resumen: ResumenPeriodo,
  enProceso: Caja[],
  esPeriodoActual: boolean,
  avance: AvanceGrupo[] = [],
): string {
  const periodo = descripcionPeriodo(resumen.tipo, resumen.desde);
  const nombre = nombrePeriodo(resumen.tipo);
  const partes: string[] = [];
  const n = resumen.totalCajas;

  if (n > 0) {
    const numeros = listaNatural(
      [...resumen.cajas].sort((a, b) => Number(a.numero) - Number(b.numero)).map((c) => c.numero),
    );
    const cajasTxt = n === 1 ? `la caja ${numeros}` : `${n} cajas (${numeros})`;
    let frase =
      `Durante ${periodo} se culminó la revisión y organización de ${cajasTxt} ` +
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
      `Durante ${periodo} se avanzó en la revisión y organización del archivo; ` +
        `en este periodo no se culminaron cajas.`,
    );
  }

  if (enProceso.length) {
    const corte = esPeriodoActual
      ? "A la fecha de este informe"
      : `Al cierre ${resumen.tipo === "mensual" ? "del" : "de la"} ${nombre}`;
    const enQue = `${resumen.tipo === "mensual" ? "el" : "la"} ${nombre} en que se`;
    const detalle = listaNatural(enProceso.map((c) => `${c.numero} (${c.carpetas} carpetas)`));
    partes.push(
      `${corte}, ${plural(enProceso.length, "la caja", "las cajas")} ${detalle} ` +
        `${plural(enProceso.length, "continúa", "continúan")} en proceso y se ` +
        `${plural(enProceso.length, "reportará", "reportarán")} en ${enQue} ` +
        `${plural(enProceso.length, "culmine", "culminen")}.`,
    );
  }

  // Solo hablo del avance de las vigencias cuyo total de cajas ya conozco;
  // las demas salen en la tabla como "sin definir".
  const conMeta = avance.filter((a) => a.asignadas !== null);
  if (conMeta.length) {
    // "de la vigencia 2021 (inactivos) se han culminado 12 de las 13 cajas
    // asignadas (92 %) y de la vigencia 2022 (activos), 3 de las 10 (30 %)"
    const [primera, ...resto] = conMeta.map((a) => ({ ...a, asignadas: a.asignadas! }));
    const cuenta = (culminadas: number, asignadas: number) =>
      asignadas === 1 ? `${culminadas} de 1` : `${culminadas} de las ${asignadas}`;
    const frases = [
      `de la vigencia ${vigencia(primera)} se ${plural(primera.culminadas, "ha", "han")} culminado ` +
        `${cuenta(primera.culminadas, primera.asignadas)} ${plural(primera.asignadas, "caja asignada", "cajas asignadas")} (${primera.porcentaje} %)`,
      ...resto.map((a) => `de la vigencia ${vigencia(a)}, ${cuenta(a.culminadas, a.asignadas)} (${a.porcentaje} %)`),
    ];
    partes.push(`En cuanto al avance por vigencia, ${listaNatural(frases)}.`);
  }

  return partes.join(" ");
}

function vigencia(g: Grupo) {
  return `${g.anio} (${g.clasificacion === "ACTIVA" ? "activos" : "inactivos"})`;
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
