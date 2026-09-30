import { paraBuscar } from "./texto";
// La base institucional de historias academicas, con la misma estructura
// del formato RegistroDoc: los 15 campos fijos y, por cada documento del
// expediente, su fecha, su tipo (de la hoja "Listas") y su folio.
//
// El Excel solo sirve para poblar esta base; desde aqui se podra exportar
// otra vez en ese mismo formato por año, clasificacion o caja.

// Un documento del expediente como va en el RegistroDoc: fecha, tipo y folio.
export interface DocumentoRegistro {
  fecha: string | null; // "dd/mm/aaaa"; si el Excel no la trae, queda vacia
  tipo: string;
  folio: string | null; // "1", "6-8"
}

// Una fila del RegistroDoc: los 15 campos fijos y los documentos.
export interface FilaRegistro {
  documento: string;
  nombre: string;
  apellido1: string;
  apellido2: string;
  programa: string | null;
  periodoIngreso: string | null;
  estado: string | null; // ACTIVO / INACTIVO
  observaciones: string | null;
  tipoSoporte: string | null;
  deposito: string | null;
  estante: string | null;
  cara: string | null;
  bandeja: string | null;
  caja: string | null;
  carpeta: string | null;
  documentos: DocumentoRegistro[];
  // Color de relleno en el Excel = ya revisado y organizado por un monitor
  // o por RyC. Sin color = pendiente.
  revisado: boolean;
}

// Lo que se guarda: la fila mas de donde salio y quien la toco por ultima vez.
export interface ExpedienteBase extends FilaRegistro {
  // Caja donde estaba el expediente en el inventario (la del Excel en la
  // fila pendiente); agrupa los expedientes en la base. "sin-caja" si nunca
  // tuvo una.
  cajaOrigen: string;
  // Venia dos veces en el Excel (pendiente + gestionado) y se unio.
  unido: boolean;
  actualizadoEn: string | null;
  actualizadoPor: string | null;
  // Etapa de gestion (opcionales: los expedientes importados no los traen).
  // Clasificacion de la caja donde el monitor lo organizo (su bitacora).
  clasificacionCaja?: "ACTIVA" | "INACTIVA" | null;
  // RyC confirmo que la caja anotada es donde quedo el expediente.
  cajaConfirmada?: boolean;
  // RyC acepto que quede en una caja de otra clasificacion.
  clasificacionAceptada?: boolean;
  // Si el numero de documento estaba mal en la base y se corrigio.
  documentoAnterior?: string | null;
  motivoCorreccion?: string | null;
  // Id publico del monitor que lo organizo (para resaltarlo con su color).
  organizadoPor?: string | null;
}

export const SIN_CAJA = "sin-caja";

export const CAMPOS_REGISTRO: { campo: keyof FilaRegistro; titulo: string }[] = [
  { campo: "documento", titulo: "Documento" },
  { campo: "nombre", titulo: "Nombre" },
  { campo: "apellido1", titulo: "Apellido1" },
  { campo: "apellido2", titulo: "Apellido2" },
  { campo: "programa", titulo: "Programa" },
  { campo: "periodoIngreso", titulo: "Periodo_Ingreso" },
  { campo: "estado", titulo: "Estado" },
  { campo: "observaciones", titulo: "Observaciones" },
  { campo: "tipoSoporte", titulo: "Tipo de Soporte" },
  { campo: "deposito", titulo: "Depósito" },
  { campo: "estante", titulo: "ESTANTE" },
  { campo: "cara", titulo: "CARA" },
  { campo: "bandeja", titulo: "BANDEJA" },
  { campo: "caja", titulo: "CAJA" },
  { campo: "carpeta", titulo: "CARPETA No." },
];

// Une las filas repetidas de un mismo documento. En el Excel de 2022 cada
// expediente gestionado sin caja aparece ademas como fila pendiente con su
// caja original: queda uno solo, con los datos del gestionado y la caja de
// origen de la pendiente.
export function unirRepetidos(filas: FilaRegistro[]): ExpedienteBase[] {
  const porDocumento = new Map<string, FilaRegistro[]>();
  for (const f of filas) {
    const grupo = porDocumento.get(f.documento) ?? [];
    grupo.push(f);
    porDocumento.set(f.documento, grupo);
  }
  const base = (f: FilaRegistro, cajaOrigen: string | null, unido: boolean): ExpedienteBase => ({
    ...f,
    cajaOrigen: cajaOrigen ?? SIN_CAJA,
    unido,
    actualizadoEn: null,
    actualizadoPor: null,
  });

  return [...porDocumento.values()].map((grupo) => {
    if (grupo.length === 1) return base(grupo[0], grupo[0].caja, false);
    const revisada = grupo.find((f) => f.revisado) ?? grupo[grupo.length - 1];
    const conCaja = grupo.find((f) => f.caja !== null && f !== revisada) ?? grupo.find((f) => f.caja !== null);
    // Los campos vacios del gestionado se completan con la otra fila.
    const unida = { ...revisada };
    for (const f of grupo) {
      for (const { campo } of CAMPOS_REGISTRO) {
        if (campo === "caja" || campo === "carpeta") continue;
        if ((unida[campo] === null || unida[campo] === "") && f[campo] !== null) (unida as Record<string, unknown>)[campo] = f[campo];
      }
    }
    if (!unida.documentos.length) unida.documentos = grupo.find((f) => f.documentos.length)?.documentos ?? [];
    return base(unida, conCaja?.caja ?? null, true);
  });
}

// ---------- Alertas ----------

// Los avisos que puede tener un expediente de la base.
export type Alerta = "caja-por-confirmar" | "clasificacion-distinta" | "documento-invalido";

// Clasificacion que le corresponde por el Estado del estudiante.
export function clasificacionDeEstado(estado: string | null): "ACTIVA" | "INACTIVA" | null {
  if (estado === "ACTIVO") return "ACTIVA";
  if (estado === "INACTIVO") return "INACTIVA";
  return null;
}

// Las alertas que tiene hoy un expediente.
export function alertas(e: ExpedienteBase): Alerta[] {
  const lista: Alerta[] = [];
  // Revisado sin caja, o en una caja distinta a la de origen que RyC aun no
  // confirma.
  if (e.revisado && !e.cajaConfirmada && (!e.caja || e.caja !== e.cajaOrigen)) lista.push("caja-por-confirmar");
  // Organizado en una caja de otra clasificacion (el Estado manda, pero se
  // puede cambiar: queda la alerta hasta que RyC lo acepte).
  const esperada = clasificacionDeEstado(e.estado);
  if (e.clasificacionCaja && esperada && e.clasificacionCaja !== esperada && !e.clasificacionAceptada) {
    lista.push("clasificacion-distinta");
  }
  // En el Excel hay alguna fila con texto en vez de numero de documento.
  if (!/^\d+$/.test(e.documento)) lista.push("documento-invalido");
  return lista;
}

export const TEXTO_ALERTA: Record<Alerta, string> = {
  "caja-por-confirmar": "Caja por confirmar",
  "clasificacion-distinta": "Clasificación distinta",
  "documento-invalido": "Documento no válido",
};

// ---------- Asignaciones ----------

// Lo que RyC le asigna a un monitor para que pueda editar: cajas de origen
// de una vigencia, o toda una vigencia y clasificacion (por Estado).
export interface Asignacion {
  cedula: string;
  nombre: string;
  // "2021" -> ["45", "46"]
  porCaja: Record<string, string[]>;
  // ["2021-INACTIVO"]
  porEstado: string[];
}

// Si un monitor puede editar este expediente segun lo que RyC le asigno.
export function puedeEditarExpediente(a: Asignacion | null, vigencia: number, e: ExpedienteBase): boolean {
  if (!a) return false;
  if ((a.porCaja[String(vigencia)] ?? []).includes(e.cajaOrigen)) return true;
  return e.estado !== null && a.porEstado.includes(`${vigencia}-${e.estado}`);
}

// "45-48, 50, sin caja" -> ["45","46","47","48","50","sin-caja"]
export function leerListaCajas(texto: string): string[] {
  const cajas = new Set<string>();
  for (const parte of texto.split(/[,;\s]+/).filter(Boolean)) {
    if (/^sin/i.test(parte)) { cajas.add(SIN_CAJA); continue; }
    const m = parte.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) continue;
    for (let c = Number(m[1]); c <= Number(m[2] ?? m[1]); c++) cajas.add(String(c));
  }
  return [...cajas];
}

// ["45","46","47","50"] -> "45-47, 50"
export function textoListaCajas(cajas: string[]): string {
  const nums = cajas.filter((c) => /^\d+$/.test(c)).map(Number).sort((a, b) => a - b);
  const tramos: string[] = [];
  for (let i = 0; i < nums.length; i++) {
    let j = i;
    while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++;
    tramos.push(i === j ? String(nums[i]) : `${nums[i]}-${nums[j]}`);
    i = j;
  }
  if (cajas.includes(SIN_CAJA)) tramos.push("sin caja");
  return tramos.join(", ");
}

// ---------- Planeacion ----------

// Cuantas cajas deberian salir de una vigencia y clasificacion: lo decide
// RyC; como referencia sugiero expedientes / 28 carpetas por caja.
export const CARPETAS_POR_CAJA = 28;
// Cajas que deberian salir de N expedientes (a 28 carpetas por caja).
export function cajasSugeridas(expedientes: number): number {
  return Math.ceil(expedientes / CARPETAS_POR_CAJA);
}

export const MOTIVOS_CORRECCION = [
  "Mal escrito en la base",
  "Mal ingresado al registrarlo",
  "Otro",
];

// Clave de un expediente dentro de su bloque: el documento, sin los
// caracteres que Firestore no admite en el nombre de un campo.
export function claveExpediente(documento: string): string {
  return documento.replace(/[.~*/[\]`]/g, "_");
}

// ---------- Catalogo de tipos documentales ----------

// Dos nombres son el mismo tipo documental si solo cambian espacios,
// mayusculas o tildes.
const clave = paraBuscar;

// Une las listas de tipos documentales de varios años sin repetir: dos
// nombres son el mismo si solo cambian espacios, mayusculas o tildes.
export function unirCatalogo(...listas: string[][]): string[] {
  const vistos = new Map<string, string>();
  for (const lista of listas) {
    for (const bruto of lista) {
      const limpio = bruto.replace(/\s+/g, " ").trim();
      if (limpio && !vistos.has(clave(limpio))) vistos.set(clave(limpio), limpio);
    }
  }
  return [...vistos.values()];
}

// ---------- Nombres cortos para las tablas ----------

// Los nombres de la hoja Listas son largos ("Copia de la cedula de
// ciudadania"); en las columnas de pagina de las tablas se muestra una
// version corta y el nombre completo queda al pasar el mouse y en el
// detalle. El orden importa: primero los casos mas especificos.
const CORTOS: [RegExp, string][] = [
  [/c[eé]dula de ciudadan[ií]a/i, "Cédula"],
  [/examen de estado|icfes/i, "ICFES"],
  [/diploma de (grado o )?pregrado/i, "Diploma pregrado"],
  [/acta de (grado o )?pregrado/i, "Acta pregrado"],
  [/diploma de bachiller/i, "Diploma bachiller"],
  [/acta de bachiller/i, "Acta bachiller"],
  [/recibo de pago|soportes de pago/i, "Recibo de pago"],
  [/certificado electoral/i, "Cert. electoral"],
  [/descuentos por convenios/i, "Cert. descuentos"],
  [/solicitudes acad[eé]micas/i, "Solicitudes"],
  [/v[ií]ctimas/i, "Víctimas"],
];

// El nombre corto de un tipo documental (o el mismo, sin "Copia", si no esta en la lista).
export function tipoCorto(tipo: string): string {
  for (const [patron, corto] of CORTOS) if (patron.test(tipo)) return corto;
  const sinCopia = tipo.replace(/^copia (de )?/i, "").trim();
  return sinCopia.charAt(0).toUpperCase() + sinCopia.slice(1);
}

// ---------- Paginas por folio ----------

// Para la tabla por paginas: en que paginas va cada documento segun su
// folio ("6-8" ocupa la 6, la 7 y la 8). Sin folio, va en la siguiente
// pagina libre.
export function paginasRegistro(documentos: DocumentoRegistro[]): { tipo: string; continua: boolean }[] {
  const paginas: { tipo: string; continua: boolean }[] = [];
  let siguiente = 1;
  for (const d of documentos) {
    const m = d.folio?.match(/^\s*(\d+)\s*(?:[-–a]\s*(\d+))?\s*$/);
    const desde = m ? Number(m[1]) : siguiente;
    const hasta = m?.[2] ? Math.max(desde, Number(m[2])) : desde;
    for (let p = desde; p <= hasta; p++) {
      if (!paginas[p - 1]) paginas[p - 1] = { tipo: d.tipo, continua: p > desde };
    }
    siguiente = hasta + 1;
  }
  return Array.from({ length: paginas.length }, (_, i) => paginas[i] ?? { tipo: "", continua: false });
}

// Mismo orden de siempre: del numero de documento mas bajo al mas alto.
export function compararDocumento(a: string, b: string): number {
  const x = a.replace(/\D/g, "").replace(/^0+/, "");
  const y = b.replace(/\D/g, "").replace(/^0+/, "");
  return x.length - y.length || x.localeCompare(y) || a.localeCompare(b);
}

// ---------- Log de cambios ----------

// Un cambio en el log: que campo, que tenia antes y que tiene ahora.
export interface CambioCampo {
  campo: string;
  antes: string;
  despues: string;
}

function mostrar(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Sí" : "No";
  return String(v);
}

function resumenDocumentos(docs: DocumentoRegistro[]): string {
  return docs.map((d) => `${d.tipo}${d.folio ? ` (${d.folio})` : ""}`).join("; ") || "—";
}

// Que cambio entre dos versiones de un expediente, con los nombres de las
// columnas del RegistroDoc, para el log.
export function cambiosExpediente(antes: ExpedienteBase | FilaRegistro, despues: ExpedienteBase | FilaRegistro): CambioCampo[] {
  const cambios: CambioCampo[] = [];
  for (const { campo, titulo } of CAMPOS_REGISTRO) {
    if (mostrar(antes[campo]) !== mostrar(despues[campo])) {
      cambios.push({ campo: titulo, antes: mostrar(antes[campo]), despues: mostrar(despues[campo]) });
    }
  }
  if (antes.revisado !== despues.revisado) {
    cambios.push({ campo: "Revisado", antes: mostrar(antes.revisado), despues: mostrar(despues.revisado) });
  }
  const extra = (e: ExpedienteBase | FilaRegistro) => e as Partial<ExpedienteBase>;
  const clasif = (c?: string | null) => (c === "ACTIVA" ? "Activa" : c === "INACTIVA" ? "Inactiva" : null);
  const gestion: [string, unknown, unknown][] = [
    ["Clasificación de la caja", clasif(extra(antes).clasificacionCaja), clasif(extra(despues).clasificacionCaja)],
    ["Caja confirmada", extra(antes).cajaConfirmada ?? false, extra(despues).cajaConfirmada ?? false],
    ["Clasificación aceptada", extra(antes).clasificacionAceptada ?? false, extra(despues).clasificacionAceptada ?? false],
  ];
  for (const [campo, a, d] of gestion) {
    if (mostrar(a) !== mostrar(d)) cambios.push({ campo, antes: mostrar(a), despues: mostrar(d) });
  }
  // Comparo campo por campo (no el JSON tal cual): el orden interno de las
  // propiedades no es un cambio.
  const firma = (docs: DocumentoRegistro[]) => docs.map((d) => [d.tipo, d.fecha ?? "", d.folio ?? ""].join("|")).join("\n");
  if (firma(antes.documentos) !== firma(despues.documentos)) {
    cambios.push({ campo: "Documentos", antes: resumenDocumentos(antes.documentos), despues: resumenDocumentos(despues.documentos) });
  }
  return cambios;
}

// Al importar sobre una base que ya existe manda el mas reciente: un
// expediente que viene del Excel con fecha de modificacion (un archivo que
// exporto la app) reemplaza al de la base solo si es mas nuevo; uno sin
// fecha (el Excel original) solo reemplaza lo que nunca se edito en la app.
// La caja de origen siempre es la que ya tenia en la base.
export function mezclarImportacion(existentes: ExpedienteBase[], nuevos: ExpedienteBase[]) {
  const porClave = new Map(existentes.map((e) => [claveExpediente(e.documento), e]));
  let agregados = 0;
  let reemplazados = 0;
  let conservados = 0;
  for (const n of nuevos) {
    const clave = claveExpediente(n.documento);
    const previo = porClave.get(clave);
    if (!previo) {
      agregados++;
      porClave.set(clave, n);
      continue;
    }
    const masNuevo = n.actualizadoEn
      ? !previo.actualizadoEn || n.actualizadoEn > previo.actualizadoEn
      : !previo.actualizadoEn;
    if (!masNuevo) { conservados++; continue; }
    reemplazados++;
    porClave.set(clave, { ...n, cajaOrigen: previo.cajaOrigen });
  }
  return { expedientes: [...porClave.values()], agregados, reemplazados, conservados };
}

// ---------- Hoja de control del Excel exportado ----------

// Lo que el RegistroDoc no tiene columna para guardar. Va en una hoja
// oculta "Control" del Excel que exporta la app, para que al volver a
// subirlo nada se duplique y se sepa cual version es la mas reciente.
export const CAMPOS_CONTROL = [
  "documento",
  "cajaOrigen",
  "actualizadoEn",
  "actualizadoPor",
  "clasificacionCaja",
  "cajaConfirmada",
  "clasificacionAceptada",
  "documentoAnterior",
  "motivoCorreccion",
  "unido",
  "organizadoPor",
] as const;

// Los datos de la hoja oculta "Control" para un expediente.
export type Control = Partial<Record<(typeof CAMPOS_CONTROL)[number], string | boolean | null>>;

// Los datos de control de un expediente, para la hoja oculta del Excel.
export function aControl(e: ExpedienteBase): Control {
  return Object.fromEntries(CAMPOS_CONTROL.map((c) => [c, (e as unknown as Record<string, unknown>)[c] ?? null])) as Control;
}

// Aplica la hoja de control a lo leido del Excel (si el archivo la trae).
export function conControl(e: ExpedienteBase, c: Control | undefined): ExpedienteBase {
  if (!c) return e;
  const texto = (v: unknown) => (typeof v === "string" && v !== "" ? v : null);
  const si = (v: unknown) => v === true || v === "true" || v === "TRUE";
  const clas = texto(c.clasificacionCaja);
  return {
    ...e,
    cajaOrigen: texto(c.cajaOrigen) ?? e.cajaOrigen,
    actualizadoEn: texto(c.actualizadoEn),
    actualizadoPor: texto(c.actualizadoPor),
    clasificacionCaja: clas === "ACTIVA" || clas === "INACTIVA" ? clas : null,
    cajaConfirmada: si(c.cajaConfirmada),
    clasificacionAceptada: si(c.clasificacionAceptada),
    documentoAnterior: texto(c.documentoAnterior),
    motivoCorreccion: texto(c.motivoCorreccion),
    unido: si(c.unido) || e.unido,
    organizadoPor: texto(c.organizadoPor),
  };
}
