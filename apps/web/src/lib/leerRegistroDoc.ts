import type { Control, DocumentoRegistro, FilaRegistro } from "@bitacora/core";

// Lee un Excel con el formato RegistroDoc. Uso SheetJS (se carga solo al
// importar): lee el archivo de 10 MB en segundos y trae el color de relleno,
// que es lo que dice si un expediente ya fue revisado. ExcelJS se quedaba
// sin memoria con estos archivos.

// Lo que se saca de un Excel RegistroDoc.
export interface LecturaRegistro {
  vigencia: number | null;
  filas: FilaRegistro[];
  catalogo: string[];
  // Solo en los Excel que exporto la app: documento -> datos de control.
  control: Map<string, Control>;
}

const FILA_ENCABEZADO = 3;
const COLUMNAS_FIJAS = 15;
const MAX_FILAS = 20000;

type Celda = { v?: unknown; w?: string; s?: { patternType?: string; fgColor?: { rgb?: string; theme?: number } } } | undefined;

function texto(c: Celda): string | null {
  if (!c || c.v === undefined || c.v === null) return null;
  if (c.v instanceof Date) return fecha(c.v);
  const t = String(c.v).replace(/\s+/g, " ").trim();
  return t === "" ? null : t;
}

function fecha(d: Date): string {
  // Las fechas de Excel no tienen zona: tomo el dia en UTC para que no
  // corra un dia hacia atras en Colombia.
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getUTCFullYear()}`;
}

function conRelleno(c: Celda): boolean {
  return Boolean(c?.s?.patternType && c.s.patternType !== "none");
}

// Lee el Excel: filas de la hoja RegistroDoc, tipos de la hoja Listas y,
// si la tiene, la hoja oculta Control.
export async function leerRegistroDoc(archivo: File): Promise<LecturaRegistro> {
  const XLSX = await import("xlsx");
  const libro = XLSX.read(await archivo.arrayBuffer(), {
    cellStyles: true,
    cellDates: true,
    sheets: ["RegistroDoc", "Listas", "Control"],
    sheetRows: MAX_FILAS,
  });
  const hoja = libro.Sheets["RegistroDoc"];
  if (!hoja) throw new Error("El archivo no tiene la hoja RegistroDoc.");
  const celda = (fila: number, col: number): Celda => hoja[XLSX.utils.encode_cell({ r: fila - 1, c: col - 1 })];

  const encabezado = texto(celda(FILA_ENCABEZADO, 1));
  if (encabezado?.toLowerCase() !== "documento") {
    throw new Error("La hoja RegistroDoc no tiene el encabezado esperado (Documento en la fila 3).");
  }
  const ultimaColumna = XLSX.utils.decode_range(hoja["!ref"] ?? "A1").e.c + 1;
  const ultimaFila = Math.min(XLSX.utils.decode_range(hoja["!ref"] ?? "A1").e.r + 1, MAX_FILAS);

  const filas: FilaRegistro[] = [];
  for (let r = FILA_ENCABEZADO + 1; r <= ultimaFila; r++) {
    // Toda fila con algo en "Documento" es un expediente, aunque ese algo
    // no sea un numero (queda con alerta para corregirlo).
    const documento = texto(celda(r, 1))?.replace(/\.0$/, "") ?? null;
    if (!documento) continue;
    const f = (col: number) => texto(celda(r, col));
    const documentos: DocumentoRegistro[] = [];
    for (let c = COLUMNAS_FIJAS + 1; c + 2 <= ultimaColumna; c += 3) {
      const tipo = f(c + 1);
      const fechaDoc = f(c);
      const folio = f(c + 2);
      if (!tipo && !fechaDoc && !folio) continue;
      documentos.push({ fecha: fechaDoc, tipo: tipo ?? "", folio });
    }
    filas.push({
      documento,
      nombre: f(2) ?? "",
      apellido1: f(3) ?? "",
      apellido2: f(4) ?? "",
      programa: f(5),
      periodoIngreso: f(6),
      estado: f(7)?.toUpperCase() ?? null,
      observaciones: f(8),
      tipoSoporte: f(9),
      deposito: f(10),
      estante: f(11),
      cara: f(12),
      bandeja: f(13),
      caja: f(14),
      carpeta: f(15),
      documentos,
      revisado: conRelleno(celda(r, 1)),
    });
  }

  // Tipos documentales: columna B de "Listas" desde la fila 4, hasta la
  // marca "[…" con que el formato cierra la lista (o hasta donde empieza la
  // lista de programas, en el formato de 2021).
  const catalogo: string[] = [];
  const listas = libro.Sheets["Listas"];
  if (listas) {
    for (let r = 4; r < 200; r++) {
      const v = texto(listas[XLSX.utils.encode_cell({ r: r - 1, c: 1 })] as Celda);
      if (!v) continue;
      if (v.startsWith("[") || /^programas acad/i.test(v)) break;
      if (!v.startsWith("=") && !/^(documento|listado_documentos)$/i.test(v)) catalogo.push(v);
    }
  }

  const control = new Map<string, Control>();
  const hojaControl = libro.Sheets["Control"];
  if (hojaControl) {
    const filasControl = XLSX.utils.sheet_to_json<Control>(hojaControl, { defval: null, raw: false });
    for (const c of filasControl) if (typeof c.documento === "string") control.set(c.documento, c);
  }

  const vigencia = Number(archivo.name.match(/(20\d\d)/)?.[1]) || null;
  return { vigencia, filas, catalogo, control };
}
