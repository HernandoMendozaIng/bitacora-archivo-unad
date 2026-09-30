import type { Caja, CajaPublica, Meta, MonitorPublico, TipoPeriodo, Usuario } from "./types";
import type { Grupo } from "./report";
import { claveGrupo, enGrupo, gruposTrabajados, listaNatural, metaDe, plural, porcentaje } from "./report";
import { cierrePeriodo, descripcionPeriodo, inicioPeriodo } from "./periodo";

// Lo que publico de mi bitacora para el resto del equipo.
export function aMonitorPublico(usuario: Usuario & { idPublico: string }, firma: boolean, cajas: Caja[], metas: Meta[]): MonitorPublico {
  return {
    id: usuario.idPublico,
    nombre: usuario.nombre,
    tipologia: usuario.rol,
    firma,
    color: usuario.color ?? null,
    metas: metas.filter((m) => m.clasificacion !== null),
    cajas: cajas.map(
      (c): CajaPublica => ({
        numero: c.numero,
        carpetas: c.carpetas,
        fechaInicio: c.fechaInicio,
        fechaFin: c.fechaFin,
        anioDocumentos: c.anioDocumentos,
        clasificacion: c.clasificacion,
        compartidaCon: c.compartidaCon ?? null,
      }),
    ),
  };
}

// Un grupo (vigencia + clasificacion) con los monitores que trabajan en el.
export interface GrupoEquipo extends Grupo {
  // Siempre yo primero, y despues los compañeros por nombre.
  miembros: MonitorPublico[];
}

function trabajaEn(m: MonitorPublico, g: Grupo): boolean {
  return gruposTrabajados(m.cajas, m.metas).some((x) => claveGrupo(x) === claveGrupo(g));
}

// Dos monitores quedan vinculados en cuanto trabajan la misma vigencia y
// la misma clasificacion, sea porque tienen cajas o porque tienen meta.
// Solo devuelvo los grupos donde tengo al menos un compañero.
export function gruposVinculados(yo: MonitorPublico, todos: MonitorPublico[]): GrupoEquipo[] {
  const otros = todos.filter((m) => m.id !== yo.id).sort((a, b) => a.nombre.localeCompare(b.nombre));
  return gruposTrabajados(yo.cajas, yo.metas)
    .map((g) => ({ ...g, miembros: [yo, ...otros.filter((m) => trabajaEn(m, g))] }))
    .filter((g) => g.miembros.length > 1);
}

// Compañeros que ya tienen registrada una caja con el mismo numero, año y
// clasificacion: puede ser la misma caja fisica, y eso lo decide el monitor.
export function posiblesDuplicados(
  yoId: string,
  todos: MonitorPublico[],
  numero: string,
  anio: number | null,
  clasificacion: string | null,
): MonitorPublico[] {
  if (anio === null || !clasificacion) return [];
  return todos.filter(
    (m) =>
      m.id !== yoId &&
      m.cajas.some((c) => c.numero === numero && c.anioDocumentos === anio && c.clasificacion === clasificacion),
  );
}

// Como va un monitor dentro de su grupo, al cierre de un periodo.
export interface AvanceMiembro {
  monitor: MonitorPublico;
  asignadas: number | null;
  culminadas: number;
  porcentaje: number | null;
  // Lo que suma a la barra conjunta: sus culminadas menos las cajas que
  // comparte con alguien del grupo (esas ya las cuenta el otro).
  aporte: number;
  periodo: { cajas: CajaPublica[]; carpetas: number };
}

// Como va todo el grupo: cada monitor, el total conjunto y lo del periodo.
export interface AvanceEquipo extends Grupo {
  miembros: AvanceMiembro[];
  conjunto: { asignadas: number; culminadas: number; porcentaje: number | null };
  sinMeta: MonitorPublico[];
  compartidas: string[];
  periodo: { cajas: number; carpetas: number };
}

// El avance de un grupo al cierre del periodo. Cada monitor se mide contra
// su propia meta; la barra conjunta suma solo a quienes ya anotaron meta
// (sumar culminadas de alguien sin meta inflaria el porcentaje), y una
// caja marcada como "la misma" cuenta una sola vez.
export function avanceEquipo(grupo: GrupoEquipo, tipo: TipoPeriodo, desde: string): AvanceEquipo {
  const hasta = cierrePeriodo(tipo, desde);
  const conMeta = new Set(grupo.miembros.filter((m) => metaDe(m.metas, grupo) !== null).map((m) => m.id));
  const ids = new Set(grupo.miembros.map((m) => m.id));
  const compartidas = new Set<string>();
  const porId = new Map(grupo.miembros.map((m) => [m.id, m]));

  // Una caja compartida la cuenta el compañero con quien la comparto -si
  // el esta entre los que se suman. Si por algun motivo los dos la
  // marcamos, desempato por id para que cuente exactamente una vez.
  const laCuentaOtro = (duenio: MonitorPublico, c: CajaPublica, sumados: Set<string>) => {
    const otro = c.compartidaCon ? porId.get(c.compartidaCon) : undefined;
    if (!otro || !sumados.has(otro.id)) return false;
    const reciproca = otro.cajas.some(
      (x) => x.numero === c.numero && enGrupo(x, grupo) && x.compartidaCon === duenio.id,
    );
    return !reciproca || duenio.id > otro.id;
  };

  const miembros = grupo.miembros.map((monitor): AvanceMiembro => {
    const cajas = monitor.cajas.filter((c) => enGrupo(c, grupo) && c.fechaInicio <= hasta);
    const culminadasCajas = cajas.filter((c) => c.fechaFin && c.fechaFin <= hasta);
    const repetida = (c: CajaPublica) => !!c.compartidaCon && ids.has(c.compartidaCon);
    culminadasCajas.filter(repetida).forEach((c) => compartidas.add(c.numero));
    const asignadas = metaDe(monitor.metas, grupo);
    const enPeriodo = culminadasCajas.filter((c) => inicioPeriodo(tipo, c.fechaFin!) === desde);
    return {
      monitor,
      asignadas,
      culminadas: culminadasCajas.length,
      porcentaje: porcentaje(culminadasCajas.length, asignadas),
      aporte: culminadasCajas.filter((c) => !laCuentaOtro(monitor, c, conMeta)).length,
      periodo: {
        cajas: enPeriodo.sort((a, b) => Number(a.numero) - Number(b.numero)),
        carpetas: enPeriodo.reduce((s, c) => s + c.carpetas, 0),
      },
    };
  });

  const medidos = miembros.filter((m) => conMeta.has(m.monitor.id));
  const asignadas = medidos.reduce((s, m) => s + m.asignadas!, 0);
  const culminadas = medidos.reduce((s, m) => s + m.aporte, 0);
  // En el periodo tambien descuento las compartidas, para no reportar la
  // misma caja dos veces en el total del grupo.
  const periodoUnicas = miembros.flatMap((m) => m.periodo.cajas.filter((c) => !laCuentaOtro(m.monitor, c, ids)));
  return {
    ...grupo,
    miembros,
    conjunto: { asignadas, culminadas, porcentaje: porcentaje(culminadas, asignadas || null) },
    sinMeta: miembros.filter((m) => m.asignadas === null).map((m) => m.monitor),
    compartidas: [...compartidas].sort((a, b) => Number(a) - Number(b)),
    periodo: { cajas: periodoUnicas.length, carpetas: periodoUnicas.reduce((s, c) => s + c.carpetas, 0) },
  };
}

// El texto que acompaña las barras, para que el director no tenga que
// leer la grafica para entender el estado del grupo.
export function parrafoEquipo(a: AvanceEquipo, tipo: TipoPeriodo, desde: string): string {
  const clase = a.clasificacion === "ACTIVA" ? "activos" : "inactivos";
  const partes: string[] = [];
  const n = a.miembros.length;
  partes.push(
    `En la vigencia ${a.anio} (expedientes ${clase}) trabajan ${n} monitores: ` +
      `${listaNatural(a.miembros.map((m) => m.monitor.nombre))}.`,
  );

  const conMeta = a.miembros.filter((m) => m.asignadas !== null);
  if (conMeta.length) {
    const detalle = conMeta.map(
      (m) => `${m.monitor.nombre} lleva ${m.culminadas} de ${m.asignadas} ${plural(m.asignadas!, "caja asignada", "cajas asignadas")} (${m.porcentaje} %)`,
    );
    partes.push(`${listaNatural(detalle)}.`);
  }
  if (a.sinMeta.length) {
    partes.push(
      `${listaNatural(a.sinMeta.map((m) => m.nombre))} aún no ${plural(a.sinMeta.length, "ha", "han")} registrado ` +
        `el total de cajas asignadas, por lo que ${plural(a.sinMeta.length, "su avance no se incluye", "sus avances no se incluyen")} en el porcentaje conjunto.`,
    );
  }
  if (a.conjunto.porcentaje !== null) {
    partes.push(
      `En conjunto, el grupo ha culminado ${a.conjunto.culminadas} de ${a.conjunto.asignadas} cajas asignadas (${a.conjunto.porcentaje} %).`,
    );
  }
  if (a.compartidas.length) {
    partes.push(
      `${plural(a.compartidas.length, "La caja", "Las cajas")} ${listaNatural(a.compartidas)} ` +
        `${plural(a.compartidas.length, "fue trabajada", "fueron trabajadas")} por más de un monitor y se ` +
        `${plural(a.compartidas.length, "cuenta", "cuentan")} una sola vez en el total del grupo.`,
    );
  }
  const periodo = descripcionPeriodo(tipo, desde);
  partes.push(
    a.periodo.cajas
      ? `Durante ${periodo} el grupo culminó ${a.periodo.cajas} ${plural(a.periodo.cajas, "caja", "cajas")}, ` +
          `para un total de ${a.periodo.carpetas} ${plural(a.periodo.carpetas, "carpeta", "carpetas")}.`
      : `Durante ${periodo} el grupo no culminó cajas de esta vigencia.`,
  );
  return partes.join(" ");
}
