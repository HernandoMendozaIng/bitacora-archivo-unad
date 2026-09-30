import { describe, expect, it } from "vitest";
import type { FilaRegistro } from "./registro";
import { alertas, cambiosExpediente, compararDocumento, mezclarImportacion, paginasRegistro, unirCatalogo, unirRepetidos } from "./registro";

function fila(documento: string, extra: Partial<FilaRegistro> = {}): FilaRegistro {
  return {
    documento, nombre: "ANA", apellido1: "RUIZ", apellido2: "PEREZ", programa: "Psicología", periodoIngreso: "16-01",
    estado: "INACTIVO", observaciones: null, tipoSoporte: "H (Híbrido)", deposito: "2", estante: "e1", cara: null,
    bandeja: null, caja: "45", carpeta: "900",
    documentos: [{ fecha: "08/03/2022", tipo: "Copia de la cedula de ciudadanía", folio: "1" }],
    revisado: false, ...extra,
  };
}

describe("unirRepetidos", () => {
  it("deja igual un expediente que aparece una sola vez", () => {
    const [e] = unirRepetidos([fila("1")]);
    expect(e).toMatchObject({ documento: "1", cajaOrigen: "45", unido: false, revisado: false });
  });

  it("une la fila pendiente con la gestionada sin caja", () => {
    const gestionada = fila("2", {
      revisado: true, caja: null, carpeta: null, deposito: null, estante: null, periodoIngreso: null,
      documentos: [{ fecha: null, tipo: "Copia de la cedula de ciudadanía", folio: "1" }, { fecha: null, tipo: "Acta de Compromiso", folio: "2-4" }],
    });
    const [e] = unirRepetidos([fila("2"), gestionada]);
    expect(e.unido).toBe(true);
    expect(e.revisado).toBe(true);
    expect(e.cajaOrigen).toBe("45");
    expect(e.caja).toBeNull();
    expect(e.documentos).toHaveLength(2);
    // Lo que el gestionado no traia se completa con la otra fila.
    expect(e.periodoIngreso).toBe("16-01");
    expect(alertas(e)).toEqual(["caja-por-confirmar"]);
  });

  it("un gestionado sin pareja y sin caja queda en sin-caja con alerta", () => {
    const [e] = unirRepetidos([fila("3", { revisado: true, caja: null })]);
    expect(e.cajaOrigen).toBe("sin-caja");
    expect(alertas(e)).toEqual(["caja-por-confirmar"]);
  });
});

describe("unirCatalogo", () => {
  it("une las listas de dos años sin repetir, aunque cambien espacios o tildes", () => {
    expect(
      unirCatalogo(
        ["Copia de la cedula de ciudadanía ", "Hoja de vida", "Recibo de Pago / Soportes de Pago"],
        ["Copia de la cédula de ciudadanía", "Hoja  de vida", "Recibo de pago ", "Certificado SISBEN"],
      ),
    ).toEqual(["Copia de la cedula de ciudadanía", "Hoja de vida", "Recibo de Pago / Soportes de Pago", "Recibo de pago", "Certificado SISBEN"]);
  });
});

describe("paginasRegistro", () => {
  it("ubica cada documento en sus paginas segun el folio", () => {
    const p = paginasRegistro([
      { fecha: null, tipo: "Cédula", folio: "1" },
      { fecha: null, tipo: "Diploma", folio: "2" },
      { fecha: null, tipo: "Acta de Compromiso", folio: "3-5" },
      { fecha: null, tipo: "Recibo", folio: null },
    ]);
    expect(p.map((x) => (x.continua ? `(${x.tipo})` : x.tipo))).toEqual([
      "Cédula", "Diploma", "Acta de Compromiso", "(Acta de Compromiso)", "(Acta de Compromiso)", "Recibo",
    ]);
  });
});

describe("compararDocumento", () => {
  it("ordena como numero", () => {
    expect(["1096372845", "9123456", "52987614"].sort(compararDocumento)).toEqual(["9123456", "52987614", "1096372845"]);
  });
});

describe("cambiosExpediente", () => {
  it("lista lo que cambio con los nombres del RegistroDoc", () => {
    const antes = fila("5");
    const despues = { ...fila("5"), caja: "12", revisado: true, documentos: [...antes.documentos, { fecha: null, tipo: "Hoja de vida", folio: "2" }] };
    expect(cambiosExpediente(antes, despues)).toEqual([
      { campo: "CAJA", antes: "45", despues: "12" },
      { campo: "Revisado", antes: "No", despues: "Sí" },
      { campo: "Documentos", antes: "Copia de la cedula de ciudadanía (1)", despues: "Copia de la cedula de ciudadanía (1); Hoja de vida (2)" },
    ]);
  });
});

describe("cambiosExpediente sin cambios reales", () => {
  it("no marca Documentos si solo cambia el orden interno de los campos", () => {
    const antes = fila("6");
    const despues = { ...antes, documentos: antes.documentos.map((d) => ({ tipo: d.tipo, folio: d.folio, fecha: d.fecha })) };
    expect(cambiosExpediente(antes, despues)).toEqual([]);
  });
});

describe("mezclarImportacion", () => {
  it("agrega lo nuevo, reemplaza lo no tocado y conserva lo editado en la app", () => {
    const [a, b] = unirRepetidos([fila("1"), fila("2")]);
    const editado = { ...b, caja: "12", actualizadoEn: "2026-09-30", actualizadoPor: "Hernando" };
    const [a2, b2, c2] = unirRepetidos([fila("1", { programa: "Otro" }), fila("2", { programa: "Otro" }), fila("3")]);
    const r = mezclarImportacion([a, editado], [a2, b2, c2]);
    expect([r.agregados, r.reemplazados, r.conservados]).toEqual([1, 1, 1]);
    expect(r.expedientes.find((e) => e.documento === "2")?.caja).toBe("12");
    expect(r.expedientes.find((e) => e.documento === "1")?.programa).toBe("Otro");
  });
});
