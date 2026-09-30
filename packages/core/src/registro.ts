// La base institucional de historias academicas, con la misma estructura
// del formato RegistroDoc: los 15 campos fijos y, por cada documento del
// expediente, su fecha, su tipo (de la hoja "Listas") y su folio.
//
// El Excel solo sirve para poblar esta base; desde aqui se podra exportar
// otra vez en ese mismo formato por año, clasificacion o caja.

export interface DocumentoRegistro {
  fecha: string | null; // "dd/mm/aaaa"; si el Excel no la trae, queda vacia
  tipo: string;
  folio: string | null; // "1", "6-8"
}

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

export type Alerta = "caja-por-confirmar" | "documento-invalido";

export function alertas(e: ExpedienteBase): Alerta[] {
  const lista: Alerta[] = [];
  // Revisado pero sin caja: se gestiono sin anotar en que caja quedo.
  if (e.revisado && !e.caja) lista.push("caja-por-confirmar");
  // En el Excel hay alguna fila con texto en vez de numero de documento.
  if (!/^\d+$/.test(e.documento)) lista.push("documento-invalido");
  return lista;
}

export const TEXTO_ALERTA: Record<Alerta, string> = {
  "caja-por-confirmar": "Caja por confirmar",
  "documento-invalido": "Documento no válido",
};

// Clave de un expediente dentro de su bloque: el documento, sin los
// caracteres que Firestore no admite en el nombre de un campo.
export function claveExpediente(documento: string): string {
  return documento.replace(/[.~*/[\]`]/g, "_");
}

// ---------- Catalogo de tipos documentales ----------

function clave(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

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
export function cambiosExpediente(antes: FilaRegistro, despues: FilaRegistro): CambioCampo[] {
  const cambios: CambioCampo[] = [];
  for (const { campo, titulo } of CAMPOS_REGISTRO) {
    if (mostrar(antes[campo]) !== mostrar(despues[campo])) {
      cambios.push({ campo: titulo, antes: mostrar(antes[campo]), despues: mostrar(despues[campo]) });
    }
  }
  if (antes.revisado !== despues.revisado) {
    cambios.push({ campo: "Revisado", antes: mostrar(antes.revisado), despues: mostrar(despues.revisado) });
  }
  // Comparo campo por campo (no el JSON tal cual): el orden interno de las
  // propiedades no es un cambio.
  const firma = (docs: DocumentoRegistro[]) => docs.map((d) => [d.tipo, d.fecha ?? "", d.folio ?? ""].join("|")).join("\n");
  if (firma(antes.documentos) !== firma(despues.documentos)) {
    cambios.push({ campo: "Documentos", antes: resumenDocumentos(antes.documentos), despues: resumenDocumentos(despues.documentos) });
  }
  return cambios;
}

// Al importar sobre una base que ya existe: lo que se edito en la app
// manda sobre el Excel (el Excel es solo para poblar).
export function mezclarImportacion(existentes: ExpedienteBase[], nuevos: ExpedienteBase[]) {
  const porClave = new Map(existentes.map((e) => [claveExpediente(e.documento), e]));
  let agregados = 0;
  let reemplazados = 0;
  let conservados = 0;
  for (const n of nuevos) {
    const clave = claveExpediente(n.documento);
    const previo = porClave.get(clave);
    if (!previo) agregados++;
    else if (previo.actualizadoEn) { conservados++; continue; }
    else reemplazados++;
    porClave.set(clave, n);
  }
  return { expedientes: [...porClave.values()], agregados, reemplazados, conservados };
}
