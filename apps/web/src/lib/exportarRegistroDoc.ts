import type { ExpedienteBase } from "@bitacora/core";
import { descargar } from "./descargar";
import { CAMPOS_CONTROL, CAMPOS_REGISTRO, aControl, compararDocumento } from "@bitacora/core";

// Exporta con la misma estructura del formato RegistroDoc: fila 1 con la
// ubicacion fisica, fila 2 con el numero de cada columna, fila 3 con los
// encabezados (los 15 fijos y "Fecha doc N / Documento N / Folio doc N") y
// los expedientes desde la fila 4. Los revisados van con relleno amarillo,
// como en el original. ExcelJS se carga solo al exportar.

// Relleno de lo que exporta Hernando desde Expedientes: el "Azul oscuro,
// Texto 2, Claro 80%" de la paleta de Excel.
export const RELLENO_HERNANDO = "FFC5D9F1";

export async function exportarRegistroDoc(
  vigencia: number,
  expedientes: ExpedienteBase[],
  nombre: string,
  // Color de cada monitor: lo que organizo sale con su color en vez del
  // amarillo.
  colores: Map<string, string> = new Map(),
  // Relleno de los revisados que no tienen color de monitor.
  relleno = "FFFFFF00",
) {
  const { default: ExcelJS } = await import("exceljs");
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet("RegistroDoc", { views: [{ state: "frozen", ySplit: 3, xSplit: 1 }] });

  const ordenados = [...expedientes].sort((a, b) => compararDocumento(a.documento, b.documento));
  const maxDocs = Math.max(1, ...ordenados.map((e) => e.documentos.length));
  const fijas = CAMPOS_REGISTRO.length;
  const totalColumnas = fijas + maxDocs * 3;

  const fila1: (string | number | null)[] = ["Vigencia:", vigencia, null, null, null, null, null, null, null, "UBICACIÓN FÍSICA DEL EXPEDIENTE"];
  for (let n = 1; n <= maxDocs; n++) fila1[fijas + (n - 1) * 3] = n;
  hoja.addRow(fila1);
  hoja.addRow(Array.from({ length: totalColumnas }, (_, i) => i + 1));
  const encabezados = CAMPOS_REGISTRO.map((c) => c.titulo);
  for (let n = 1; n <= maxDocs; n++) encabezados.push(`Fecha doc ${n}`, `Documento ${n}`, `Folio doc ${n}`);
  const enc = hoja.addRow(encabezados);
  enc.font = { bold: true };
  enc.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD9E1F2" } };

  for (const e of ordenados) {
    const valores: (string | null)[] = CAMPOS_REGISTRO.map((c) => {
      const v = e[c.campo];
      return v === null || v === undefined || v === "" ? null : String(v);
    });
    for (const d of e.documentos) valores.push(d.fecha, d.tipo, d.folio);
    const fila = hoja.addRow(valores);
    if (e.revisado) {
      const color = e.organizadoPor ? colores.get(e.organizadoPor) : undefined;
      const argb = color ? `FF${color.replace("#", "").toUpperCase()}` : relleno;
      for (let c = 1; c <= fijas + e.documentos.length * 3; c++) {
        fila.getCell(c).fill = { type: "pattern", pattern: "solid", fgColor: { argb } };
      }
    }
  }
  // Hoja oculta de control: lo que el formato no tiene donde guardar (caja
  // de origen, ultima modificacion...). La hoja RegistroDoc queda igual al
  // formato; esta solo sirve para que al volver a subir el archivo nada se
  // duplique y gane la version mas reciente.
  const control = libro.addWorksheet("Control", { state: "veryHidden" });
  control.addRow([...CAMPOS_CONTROL]);
  for (const e of ordenados) {
    const c = aControl(e);
    control.addRow(CAMPOS_CONTROL.map((k) => (c[k] === null || c[k] === undefined ? null : String(c[k]))));
  }

  hoja.getColumn(1).width = 14;
  hoja.getColumn(1).numFmt = "@";
  for (let c = 2; c <= 5; c++) hoja.getColumn(c).width = 20;

  const buffer = await libro.xlsx.writeBuffer();
  descargar(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${nombre}.xlsx`);
}
