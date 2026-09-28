import { describe, expect, it } from "vitest";
import { documentoPorPagina, faltantes, interpretarDictado, paginar } from "./expedientes";

const nombres = (d: { documentos: { nombre: string }[] }) => d.documentos.map((x) => x.nombre);
const paginas = (d: { documentos: { nombre: string; paginas: number }[] }) =>
  paginar(d.documentos).map((x) => `${x.nombre}:${x.desde}-${x.hasta}`);

describe("paginar", () => {
  it("si falta el diploma, el acta pasa a la pagina 2", () => {
    const docs = [
      { nombre: "Documento de identidad", paginas: 1 },
      { nombre: "Acta", paginas: 1 },
      { nombre: "ICFES", paginas: 1 },
    ];
    expect(paginar(docs).map((d) => d.desde)).toEqual([1, 2, 3]);
    expect(faltantes(docs)).toEqual(["Diploma"]);
  });

  it("un documento de varias paginas corre a los siguientes", () => {
    const docs = [
      { nombre: "Documento de identidad", paginas: 1 },
      { nombre: "Diploma", paginas: 2 },
      { nombre: "Acta", paginas: 1 },
    ];
    expect(paginar(docs).map((d) => [d.desde, d.hasta])).toEqual([[1, 1], [2, 3], [4, 4]]);
  });
});

describe("interpretarDictado", () => {
  it("entiende documento, apellidos, nombres y 'hasta el ICFES'", () => {
    const d = interpretarDictado("1096372845 Mendoza Torres Hernando José hasta el ICFES");
    expect(d.documento).toBe("1096372845");
    expect(d.apellidos).toBe("Mendoza Torres");
    expect(d.nombres).toBe("Hernando José");
    expect(paginas(d)).toEqual(["Documento de identidad:1-1", "Diploma:2-2", "Acta:3-3", "ICFES:4-4"]);
  });

  it("junta el numero aunque el dictado lo parta", () => {
    expect(interpretarDictado("109 637 2845 Vargas Laura hasta el acta").documento).toBe("1096372845");
  });

  it("'hasta el acta' deja por fuera el ICFES", () => {
    expect(nombres(interpretarDictado("654321 Quintero Pedro hasta el acta"))).toEqual(["Documento de identidad", "Diploma", "Acta"]);
  });

  it("reconoce como ICFES lo que el reconocimiento de voz escribe como IFE", () => {
    expect(nombres(interpretarDictado("654321 Quintero Pedro hasta el IFE"))).toContain("ICFES");
  });

  it("quita el faltante y sube de pagina lo que sigue", () => {
    const d = interpretarDictado("654321 Quintero Pedro hasta el ICFES falta el diploma");
    expect(paginas(d)).toEqual(["Documento de identidad:1-1", "Acta:2-2", "ICFES:3-3"]);
  });

  it("acepta varios faltantes", () => {
    expect(nombres(interpretarDictado("654321 Quintero Pedro hasta el ICFES faltan diploma y acta"))).toEqual([
      "Documento de identidad",
      "ICFES",
    ]);
  });

  it("pone los adicionales despues de la secuencia, con sus paginas", () => {
    const d = interpretarDictado(
      "654321 Quintero Pedro hasta el ICFES adicional certificado de notas dos páginas y carta de solicitud",
    );
    expect(paginas(d)).toEqual([
      "Documento de identidad:1-1",
      "Diploma:2-2",
      "Acta:3-3",
      "ICFES:4-4",
      "Certificado de notas:5-6",
      "Carta de solicitud:7-7",
    ]);
  });

  it("dice 'Diploma pregrado' solo si se dicta explicitamente", () => {
    expect(nombres(interpretarDictado("654321 Quintero Pedro hasta el ICFES"))[1]).toBe("Diploma");
    expect(nombres(interpretarDictado("654321 Quintero Pedro hasta el ICFES diploma de pregrado dos hojas"))[1]).toBe(
      "Diploma pregrado",
    );
    expect(paginas(interpretarDictado("654321 Quintero Pedro hasta el ICFES diploma de pregrado dos hojas"))[2]).toBe("Acta:4-4");
  });

  it("usa las palabras 'apellidos' y 'nombres' si se dictan", () => {
    const d = interpretarDictado("654321 apellidos De La Hoz Camargo nombres Ana María hasta el acta");
    expect(d.apellidos).toBe("De la Hoz Camargo");
    expect(d.nombres).toBe("Ana María");
  });

  it("sin 'hasta' asume la secuencia completa", () => {
    expect(nombres(interpretarDictado("654321 Quintero Pedro sin acta"))).toEqual(["Documento de identidad", "Diploma", "ICFES"]);
  });
});

describe("documentoPorPagina", () => {
  it("pone en cada pagina su documento y marca las continuaciones", () => {
    const d = interpretarDictado("654321 Quintero Pedro hasta el ICFES falta diploma adicional certificado de notas dos paginas");
    expect(documentoPorPagina(d.documentos)).toEqual([
      { nombre: "Documento de identidad", continua: false },
      { nombre: "Acta", continua: false },
      { nombre: "ICFES", continua: false },
      { nombre: "Certificado de notas", continua: false },
      { nombre: "Certificado de notas", continua: true },
    ]);
  });
});
