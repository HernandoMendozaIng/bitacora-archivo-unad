// Pruebas del dictado por voz y de las paginas de cada expediente.
// Se corren con `npm test`.

import { describe, expect, it } from "vitest";
import { corregirNombre, dictadoDeCedula, leerCodigoCedula, leerFrenteCedula, votarLecturas, documentosDictados, observacionFaltantes, filasParaExportar, aCatalogo, aplicarNivel, nuevosParaCatalogo, cuadreCarpetas, textoCuadre, documentoPorPagina, faltantes, interpretarDictado, numerosEnCifras, ordenarPorDocumento, paginar, unirSinRepetir } from "./expedientes";

const nombres = (d: { documentos: { nombre: string }[] }) => d.documentos.map((x) => x.nombre);
const paginas = (d: { documentos: { nombre: string; paginas: number }[] }) =>
  paginar(d.documentos).map((x) => `${x.nombre}:${x.desde}-${x.hasta}`);

describe("paginar", () => {
  it("si falta el diploma, el acta pasa a la pagina 2", () => {
    const docs = [
      { nombre: "Copia de la cedula de ciudadanía", paginas: 1 },
      { nombre: "Acta de bachiller", paginas: 1 },
      { nombre: "ICFES", paginas: 1 },
    ];
    expect(paginar(docs).map((d) => d.desde)).toEqual([1, 2, 3]);
    expect(faltantes(docs)).toEqual(["Diploma de bachiller"]);
  });

  it("un documento de varias paginas corre a los siguientes", () => {
    const docs = [
      { nombre: "Copia de la cedula de ciudadanía", paginas: 1 },
      { nombre: "Diploma de bachiller", paginas: 2 },
      { nombre: "Acta de bachiller", paginas: 1 },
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
    expect(paginas(d)).toEqual(["Copia de la cedula de ciudadanía:1-1", "Diploma de bachiller:2-2", "Acta de bachiller:3-3", "ICFES:4-4"]);
  });

  it("junta el numero aunque el dictado lo parta", () => {
    expect(interpretarDictado("109 637 2845 Vargas Laura hasta el acta").documento).toBe("1096372845");
  });

  it("'hasta el acta' deja por fuera el ICFES", () => {
    expect(nombres(interpretarDictado("654321 Quintero Pedro hasta el acta"))).toEqual(["Copia de la cedula de ciudadanía", "Diploma de bachiller", "Acta de bachiller"]);
  });

  it("reconoce como ICFES lo que el reconocimiento de voz escribe como IFE", () => {
    expect(nombres(interpretarDictado("654321 Quintero Pedro hasta el IFE"))).toContain("ICFES");
  });

  it("quita el faltante y sube de pagina lo que sigue", () => {
    const d = interpretarDictado("654321 Quintero Pedro hasta el ICFES falta el diploma");
    expect(paginas(d)).toEqual(["Copia de la cedula de ciudadanía:1-1", "Acta de bachiller:2-2", "ICFES:3-3"]);
  });

  it("acepta varios faltantes", () => {
    expect(nombres(interpretarDictado("654321 Quintero Pedro hasta el ICFES faltan diploma y acta"))).toEqual([
      "Copia de la cedula de ciudadanía",
      "ICFES",
    ]);
  });

  it("pone los adicionales despues de la secuencia, con sus paginas", () => {
    const d = interpretarDictado(
      "654321 Quintero Pedro hasta el ICFES adicional certificado de notas dos páginas y carta de solicitud",
    );
    expect(paginas(d)).toEqual([
      "Copia de la cedula de ciudadanía:1-1",
      "Diploma de bachiller:2-2",
      "Acta de bachiller:3-3",
      "ICFES:4-4",
      "Certificado de notas:5-6",
      "Carta de solicitud:7-7",
    ]);
  });

  it("dice 'Diploma pregrado' solo si se dicta explicitamente", () => {
    expect(nombres(interpretarDictado("654321 Quintero Pedro hasta el ICFES"))[1]).toBe("Diploma de bachiller");
    expect(nombres(interpretarDictado("654321 Quintero Pedro hasta el ICFES diploma de pregrado dos hojas"))[1]).toBe(
      "Diploma de pregrado",
    );
    expect(paginas(interpretarDictado("654321 Quintero Pedro hasta el ICFES diploma de pregrado dos hojas"))[2]).toBe("Acta de pregrado:4-4");
  });

  it("usa las palabras 'apellidos' y 'nombres' si se dictan", () => {
    const d = interpretarDictado("654321 apellidos De La Hoz Camargo nombres Ana María hasta el acta");
    expect(d.apellidos).toBe("De la Hoz Camargo");
    expect(d.nombres).toBe("Ana María");
  });

  it("sin 'hasta' asume la secuencia completa", () => {
    expect(nombres(interpretarDictado("654321 Quintero Pedro sin acta"))).toEqual(["Copia de la cedula de ciudadanía", "Diploma de bachiller", "ICFES"]);
  });
});

describe("documentoPorPagina", () => {
  it("pone en cada pagina su documento y marca las continuaciones", () => {
    const d = interpretarDictado("654321 Quintero Pedro hasta el ICFES falta diploma adicional certificado de notas dos paginas");
    expect(documentoPorPagina(d.documentos)).toEqual([
      { nombre: "Copia de la cedula de ciudadanía", continua: false },
      { nombre: "Acta de bachiller", continua: false },
      { nombre: "ICFES", continua: false },
      { nombre: "Certificado de notas", continua: false },
      { nombre: "Certificado de notas", continua: true },
    ]);
  });
});

describe("numero de documento dictado", () => {
  const casos: [string, string][] = [
    ["uno cero nueve seis tres siete dos ocho cuatro cinco Mendoza Torres Hernando hasta el ICFES", "1096372845"],
    ["diez noventa y seis treinta y siete veintiocho cuarenta y cinco Mendoza Torres Hernando hasta el ICFES", "1096372845"],
    ["mil noventa y seis millones trescientos setenta y dos mil ochocientos cuarenta y cinco Mendoza Torres Hernando hasta el ICFES", "1096372845"],
    ["1096 millones 372 mil 845 Mendoza Torres Hernando hasta el ICFES", "1096372845"],
    ["1,096,372,845 Mendoza Torres Hernando hasta el ICFES", "1096372845"],
    ["cédula 1.096.372.845 Mendoza Torres Hernando hasta el ICFES", "1096372845"],
    ["número de documento 52 987 614 Gómez Ortiz Laura hasta el acta", "52987614"],
  ];
  for (const [dictado, esperado] of casos) {
    it(`entiende "${dictado.slice(0, 50)}…"`, () => {
      const d = interpretarDictado(dictado);
      expect(d.documento).toBe(esperado);
      expect(d.apellidos).not.toMatch(/\d|cedula|cédula|documento/i);
    });
  }

  it("no toca los numeros que no son el documento", () => {
    expect(numerosEnCifras("adicional una carta y certificado de notas dos páginas")).toBe(
      "adicional una carta y certificado de notas 2 páginas",
    );
  });

  it("toma el nombre dicho antes del numero", () => {
    const d = interpretarDictado("Mendoza Torres Hernando cédula 1096372845 hasta el ICFES");
    expect([d.documento, d.apellidos, d.nombres]).toEqual(["1096372845", "Mendoza Torres", "Hernando"]);
  });

  it("no mete la palabra cedula en los apellidos", () => {
    const d = interpretarDictado("cédula 1096372845 cédula Mendoza Torres Hernando hasta el ICFES");
    expect(d.apellidos).toBe("Mendoza Torres");
  });
});

describe("ordenarPorDocumento", () => {
  it("pone arriba el numero mas bajo, comparando como numero", () => {
    const orden = ordenarPorDocumento([{ documento: "1096372845" }, { documento: "9123456" }, { documento: "52987614" }, { documento: "1005678912" }]);
    expect(orden.map((e) => e.documento)).toEqual(["9123456", "52987614", "1005678912", "1096372845"]);
  });
});

describe("numero dictado cifra por cifra", () => {
  const casos = [
    "uno cero nueve seis tres siete dos ocho cuatro cinco Mendoza Torres Hernando hasta el ICFES",
    "Uno. Cero. Nueve. Seis. Tres. Siete. Dos. Ocho. Cuatro. Cinco. Mendoza Torres Hernando hasta el ICFES",
    "uno, cero, nueve, seis, tres, siete, dos, ocho, cuatro, cinco, Mendoza Torres Hernando hasta el ICFES",
    "1 cero 9 seis 3 siete 2 ocho 4 cinco Mendoza Torres Hernando hasta el ICFES",
    "1 0 9 6 3 7 2 8 4 5 Mendoza Torres Hernando hasta el ICFES",
    "1. 0. 9. 6. 3. 7. 2. 8. 4. 5. Mendoza Torres Hernando hasta el ICFES",
    "cédula uno cero nueve seis tres siete dos ocho cuatro cinco Mendoza Torres Hernando hasta el ICFES",
  ];
  for (const dictado of casos) {
    it(`entiende "${dictado.slice(0, 45)}…"`, () => {
      const d = interpretarDictado(dictado);
      expect([d.documento, d.apellidos, d.nombres]).toEqual(["1096372845", "Mendoza Torres", "Hernando"]);
    });
  }
});

describe("unirSinRepetir", () => {
  it("suma trozos distintos", () => {
    expect(unirSinRepetir(["uno cero ocho", "dos ocho tres"])).toBe("uno cero ocho dos ocho tres");
  });

  it("no duplica cuando cada trozo repite todo lo anterior (Chrome en Android)", () => {
    expect(unirSinRepetir(["uno", "uno cero", "uno cero ocho", "uno cero ocho dos Mendoza"])).toBe("uno cero ocho dos Mendoza");
  });

  it("respeta cifras repetidas dictadas por separado", () => {
    expect(unirSinRepetir(["dos", "dos", "ocho", "ocho"])).toBe("dos dos ocho ocho");
  });
});

describe("cuadreCarpetas", () => {
  it("dice cuantos expedientes faltan segun las carpetas de la caja", () => {
    const c = cuadreCarpetas(28, 26);
    expect(c).toMatchObject({ faltan: 2, sobran: 0 });
    expect(textoCuadre(c)).toBe("Faltan 2 expedientes por registrar: la caja tiene 28 carpetas y llevas 26.");
  });

  it("avisa si hay de mas y confirma cuando cuadra", () => {
    expect(textoCuadre(cuadreCarpetas(4, 5))).toMatch(/^Hay 1 expediente de más/);
    expect(cuadreCarpetas(4, 4)).toMatchObject({ faltan: 0, sobran: 0 });
  });
});

describe("bachiller o pregrado", () => {
  it("sin decir nada, diploma y acta son de bachiller", () => {
    expect(nombres(interpretarDictado("321 Quintero Pedro hasta el ICFES")).slice(1, 3)).toEqual(["Diploma de bachiller", "Acta de bachiller"]);
  });

  it("si se dice pregrado, diploma y acta son de pregrado", () => {
    expect(nombres(interpretarDictado("321 Quintero Pedro hasta el acta diploma de pregrado")).slice(1, 3)).toEqual(["Diploma de pregrado", "Acta de pregrado"]);
  });

  it("con hoja de vida, son de pregrado aunque no se diga", () => {
    const d = interpretarDictado("321 Quintero Pedro hasta el acta adicional hoja de vida tres paginas");
    expect(nombres(d)).toEqual(["Copia de la cedula de ciudadanía", "Diploma de pregrado", "Acta de pregrado", "Hoja de vida"]);
  });

  it("actualiza los registros viejos que decian solo Diploma y Acta", () => {
    const viejo = [{ nombre: "Copia de la cedula de ciudadanía", paginas: 1 }, { nombre: "Diploma", paginas: 1 }, { nombre: "Acta", paginas: 1 }, { nombre: "Acta de matrícula", paginas: 2 }];
    expect(aplicarNivel(viejo).map((d) => d.nombre)).toEqual(["Copia de la cedula de ciudadanía", "Diploma de bachiller", "Acta de bachiller", "Acta de matrícula"]);
    const conHoja = [{ nombre: "Copia de la cedula de ciudadanía", paginas: 1 }, { nombre: "Diploma pregrado", paginas: 1 }, { nombre: "Acta", paginas: 1 }, { nombre: "Hoja de vida", paginas: 3 }];
    expect(aplicarNivel(conHoja).map((d) => d.nombre)).toEqual(["Copia de la cedula de ciudadanía", "Diploma de pregrado", "Acta de pregrado", "Hoja de vida"]);
  });
});

describe("varios adicionales y lista de la base", () => {
  const catalogo = ["Copia de la cedula de ciudadanía", "Certificado SISBEN", "Hoja de vida", "Acta de Matricula",
    "Copia Certificado Electoral", "Soporte Unidad de Victimas", "Registro unico de victimas", "Certificado de notas", "Certificado de estudio"];

  it("cada 'adicional' es otro documento", () => {
    const d = interpretarDictado("321 Quintero Pedro hasta el ICFES adicional sisben adicional certificado electoral adicional acta de matrícula dos páginas");
    expect(nombres(d).slice(4)).toEqual(["Sisben", "Certificado electoral", "Acta de matrícula"]);
    expect(paginas(d).at(-1)).toBe("Acta de matrícula:7-8");
  });

  it("con la lista de la base usa sus nombres", () => {
    const d = interpretarDictado("321 Quintero Pedro hasta el ICFES adicional sisbén además unidad de víctimas adicional acta de matrícula", catalogo);
    expect(nombres(d).slice(4)).toEqual(["Certificado SISBEN", "Soporte Unidad de Victimas", "Acta de Matricula"]);
  });

  it("si hay duda deja lo dictado", () => {
    expect(aCatalogo("Certificado", catalogo)).toBe("Certificado");
    expect(aCatalogo("Carta del rector", catalogo)).toBe("Carta del rector");
    expect(aCatalogo("certificado electoral", catalogo)).toBe("Copia Certificado Electoral");
  });
});

describe("nuevosParaCatalogo", () => {
  it("solo los adicionales que no estan en la lista", () => {
    const docs = [
      { nombre: "Copia de la cedula de ciudadanía", paginas: 1 }, { nombre: "Diploma de pregrado", paginas: 1 },
      { nombre: "Hoja de vida", paginas: 1 }, { nombre: "cédula de ciudadanía", paginas: 1 },
      { nombre: "Carta del rector", paginas: 1 }, { nombre: "carta del rector", paginas: 2 },
    ];
    expect(nuevosParaCatalogo(docs, ["Hoja de vida", "Copia de la cedula de ciudadanía"])).toEqual([]
      .concat(["Carta del rector"] as never[]));
  });
});

describe("documentos con 'y' en el nombre", () => {
  it("paz y salvo es uno; sisben y hoja de vida son dos", () => {
    const d = interpretarDictado("321 Quintero Pedro hasta el ICFES adicional paz y salvo dos páginas adicional sisben y hoja de vida");
    expect(nombres(d).slice(4)).toEqual(["Paz y salvo", "Sisben", "Hoja de vida"]);
    expect(paginas(d)[4]).toBe("Paz y salvo:5-6");
  });

  it("usa los nombres de la lista que llevan 'y'", () => {
    const d = interpretarDictado("321 Quintero Pedro hasta el ICFES adicional recibo de pago y soportes", ["Recibo de Pago y Soportes de Pago"]);
    expect(nombres(d).slice(4)).toEqual(["Recibo de Pago y Soportes de Pago"]);
  });
});

describe("exportar lo dictado", () => {
  const dictado = {
    id: "x", cajaId: "c7", cajaNumero: "7", documento: "321", apellidos: "Mendoza Torres", nombres: "Hernando", creadoEn: "",
    documentos: [
      { nombre: "Copia de la cedula de ciudadanía", paginas: 1 },
      { nombre: "Diploma de bachiller", paginas: 2 },
      { nombre: "Sisben", paginas: 1 },
    ],
  };
  const caja = { id: "c7", numero: "7", clasificacion: "ACTIVA" };

  it("el folio sale de las paginas y se conservan el nombre y la fecha de la base", () => {
    const enBase = [{ fecha: "01/02/2021", tipo: "Copia de la cédula de ciudadanía", folio: "1" }];
    expect(documentosDictados(dictado.documentos, enBase, ["Certificado SISBEN"])).toEqual([
      { fecha: "01/02/2021", tipo: "Copia de la cédula de ciudadanía", folio: "1" },
      { fecha: null, tipo: "Diploma de bachiller", folio: "2-3" },
      { fecha: null, tipo: "Certificado SISBEN", folio: "4" },
    ]);
  });

  // En la base todos los expedientes traen la misma plantilla de cinco
  // documentos; lo que vale es lo que se encontro en la carpeta.
  it("lo dictado reemplaza la plantilla de la base: no sale lo que no se dicto", () => {
    const plantilla = ["Copia de la cedula de ciudadania", "Copia diploma de bachiller", "Copia acta de bachiller", "Copia Examen de Estado ICFES", "Recibo de pago"]
      .map((tipo, i) => ({ fecha: "05/10/2021", tipo, folio: String(i + 1) }));
    const sinDiploma = [
      { nombre: "Copia de la cedula de ciudadanía", paginas: 1 },
      { nombre: "Acta de bachiller", paginas: 1 },
      { nombre: "ICFES", paginas: 2 },
    ];
    expect(documentosDictados(sinDiploma, plantilla)).toEqual([
      { fecha: "05/10/2021", tipo: "Copia de la cedula de ciudadania", folio: "1" },
      { fecha: "05/10/2021", tipo: "Copia acta de bachiller", folio: "2" },
      { fecha: "05/10/2021", tipo: "Copia Examen de Estado ICFES", folio: "3-4" },
    ]);
  });

  it("el documento de identidad se llama como en la lista de la base, tambien en lo ya guardado", () => {
    expect(nombres(interpretarDictado("654321 Quintero Pedro hasta la cedula"))).toEqual(["Copia de la cedula de ciudadanía"]);
    const viejo = [{ nombre: "Documento de identidad", paginas: 2 }, { nombre: "ICFES", paginas: 1 }];
    expect(aplicarNivel(viejo)).toEqual([{ nombre: "Copia de la cedula de ciudadanía", paginas: 2 }, { nombre: "ICFES", paginas: 1 }]);
    expect(faltantes(viejo)).toEqual(["Diploma de bachiller", "Acta de bachiller"]);
    expect(documentosDictados(aplicarNivel(viejo))[0]).toEqual({ fecha: null, tipo: "Copia de la cedula de ciudadanía", folio: "1-2" });
  });

  it("lo que falta queda en Observaciones, sin borrar ni repetir lo que ya decia", () => {
    const docs = [{ nombre: "Copia de la cedula de ciudadanía", paginas: 1 }, { nombre: "ICFES", paginas: 1 }];
    expect(observacionFaltantes(docs)).toBe("Falta documento Diploma de bachiller; Falta documento Acta de bachiller");
    expect(observacionFaltantes(docs, "Carpeta rota; Falta documento Diploma de bachiller")).toBe(
      "Carpeta rota; Falta documento Diploma de bachiller; Falta documento Acta de bachiller",
    );
    expect(observacionFaltantes([...docs, { nombre: "Diploma de bachiller", paginas: 1 }, { nombre: "Acta de bachiller", paginas: 1 }])).toBeNull();
  });

  it("salen los dictados aunque no esten enlazados ni en la base", () => {
    const enBase = {
      documento: "999", nombre: "ANA", apellido1: "RUIZ", apellido2: "", programa: "P", periodoIngreso: null, estado: "ACTIVO",
      observaciones: null, tipoSoporte: null, deposito: null, estante: null, cara: null, bandeja: null, caja: "7", carpeta: null,
      documentos: [], revisado: true, cajaOrigen: "40", unido: false, actualizadoEn: null, actualizadoPor: null,
      clasificacionCaja: "ACTIVA" as const,
    };
    const filas = filasParaExportar([caja], [dictado], [enBase]);
    expect(filas.map((f) => f.documento)).toEqual(["999", "321"]);
    expect(filas[1]).toMatchObject({ apellido1: "MENDOZA", apellido2: "TORRES", nombre: "HERNANDO", caja: "7", revisado: true });
    expect(filas[1].observaciones).toBe("Falta documento Acta de bachiller; Falta documento ICFES");
    expect(filas[1].documentos).toHaveLength(3);
  });
});

describe("leerCodigoCedula", () => {
  // Arma los bytes del PDF417 como vienen en la cedula: campos en posiciones
  // fijas, rellenos con ceros (byte 0) al final.
  function codigo(campos: Record<number, string>, largo = 531): Uint8Array {
    const bytes = new Uint8Array(largo);
    for (const [desde, texto] of Object.entries(campos)) {
      [...texto].forEach((c, i) => (bytes[Number(desde) + i] = c.charCodeAt(0)));
    }
    return bytes;
  }

  it("saca documento, apellidos y nombres de sus posiciones", () => {
    const bytes = codigo({ 40: "16000111", 48: "0052000111", 58: "MARTINEZ", 81: "MARIN", 104: "MARIA", 127: "GABRIELA", 151: "F" });
    expect(leerCodigoCedula(bytes)).toEqual({ documento: "52000111", apellidos: "Martinez Marin", nombres: "Maria Gabriela" });
  });

  it("sin segundo nombre ni segundo apellido, y con Ñ", () => {
    const bytes = codigo({ 48: "1150000123", 58: "MUÑOZ", 104: "DAYFENIX" });
    expect(leerCodigoCedula(bytes)).toEqual({ documento: "1150000123", apellidos: "Muñoz", nombres: "Dayfenix" });
  });

  it("si no es el codigo de una cedula no devuelve nada", () => {
    expect(leerCodigoCedula(new Uint8Array(40))).toBeNull();
    expect(leerCodigoCedula(codigo({ 48: "ABC", 58: "PEREZ" }))).toBeNull();
    expect(leerCodigoCedula(codigo({ 48: "1096372845" }))).toBeNull();
  });

  it("lo escaneado se reparte igual en el dictado, aunque despues se dicten los documentos", () => {
    const datos = { documento: "1096372845", apellidos: "Barrios", nombres: "Ana María" };
    const d = interpretarDictado(`${dictadoDeCedula(datos)} hasta el ICFES, falta diploma`);
    expect([d.documento, d.apellidos, d.nombres]).toEqual(["1096372845", "Barrios", "Ana María"]);
    expect(faltantes(d.documentos)).toEqual(["Diploma de bachiller"]);
  });
});

describe("leerFrenteCedula", () => {
  // Texto tal como lo devolvio el OCR de fotocopias reales (datos cambiados).
  const fotocopia = `MEE TTD iman :
a MTS cun eds TT
| REPÚBLICA DE COLOMBIA
—— IDENTIFICACI N PERSONAL
CÉDULA DE CIUDADANÍA -——
—wmeno 1.074:863:259 + as
+ FERNANDEZ MONTAÑO. y E :
a ; - 1 Md A NA FOIE | y E
y APELLIDOS 0 pi UN a Ue AAA
a : A a e A eo 2 e AE
7 LEIDY CAROLINA 7. LE
e FIT e NT a e a
| NDMBRES — UA Cra A
A ENTO 04 AGO 200`;

  it("saca el numero, los apellidos y los nombres entre el ruido", () => {
    expect(leerFrenteCedula(fotocopia)).toEqual({ documento: "1074863259", apellidos: "Fernandez Montaño", nombres: "Leidy Carolina" });
  });

  it("con el numero mal puntuado y sin los rotulos", () => {
    const texto = `- CÉDULA DE CIUDADANÍA
mo 1.074:863259 7 -
+ FERNANDEZ MONTAÑO"".-== | e
A EA.
CLEIDY CAROLINA". 7. --7:-- BE
RAM ENTO, 04-AGO-2001 |`;
    expect(leerFrenteCedula(texto)).toEqual({ documento: "1074863259", apellidos: "Fernandez Montaño", nombres: "Cleidy Carolina" });
  });

  it("apellidos con de la y un solo nombre", () => {
    const texto = `NUMERO 72.598.134\nDE LA HOZ ARRIETA\nAPELLIDOS\nANA\nNOMBRES`;
    expect(leerFrenteCedula(texto)).toEqual({ documento: "72598134", apellidos: "De la Hoz Arrieta", nombres: "Ana" });
  });

  it("sin numero, o sin ningun rotulo de la cedula (foto de lado), no hay nada", () => {
    expect(leerFrenteCedula("REPUBLICA DE COLOMBIA\nFERNANDEZ MONTAÑO")).toBeNull();
    expect(leerFrenteCedula("Saenz “076628” POOL bemol\nYNvaYvaNIO 30 vindao\nVido did NOLOVOLLÍNSOL")).toBeNull();
  });
});

describe("votarLecturas", () => {
  it("el numero que mas se repite y el nombre que mas se parece a los demas", () => {
    const lecturas = [
      { documento: "1074863259", apellidos: "Fernandez Montaño", nombres: "Eidy Caro" },
      { documento: "107486325", apellidos: "Fernandez Montaño", nombres: "Lleidy Carolina" },
      { documento: "1074863259", apellidos: "Fernandez Montaño", nombres: "Dos" },
      { documento: "1074863259", apellidos: "", nombres: "Leidy Carolin" },
    ];
    // "Leidy Carolin" es la que mas se parece a las otras tres.
    expect(votarLecturas(lecturas)).toEqual({ documento: "1074863259", apellidos: "Fernandez Montaño", nombres: "Leidy Carolin" });
    expect(votarLecturas([])).toBeNull();
  });

  it("prefiere la lectura de nombres conocidos, pero no una incompleta", () => {
    const base = { documento: "1074863259", apellidos: "Fernandez Montaño" };
    const conError = [
      { ...base, nombres: "Maria Eernanda" },
      { ...base, nombres: "Maria Eernanda" },
      { ...base, nombres: "Maria Fernanda" },
    ];
    expect(votarLecturas(conError)?.nombres).toBe("Maria Fernanda");
    const incompleta = [
      { ...base, nombres: "Lleidy Carolina" },
      { ...base, nombres: "Keidy Carolina" },
      { ...base, nombres: "Carolina" },
    ];
    expect(votarLecturas(incompleta)?.nombres).not.toBe("Carolina");
  });
});

describe("corregirNombre", () => {
  it("corrige letras mal leidas con la lista de nombres y apellidos comunes", () => {
    expect(corregirNombre("Leidy Carolin", "nombres")).toBe("Leidy Carolina");
    expect(corregirNombre("Yurans", "nombres")).toBe("Yuranis");
    expect(corregirNombre("Fernandez Montano", "apellidos")).toBe("Fernandez Montaño");
    expect(corregirNombre("RODRIGUEZ DE LA HOZ", "apellidos")).toBe("Rodriguez de la Hoz");
  });

  it("separa dos nombres pegados", () => {
    expect(corregirNombre("Kevindavid", "nombres")).toBe("Kevin David");
  });

  it("deja como se leyo lo que no se parece a nada de la lista", () => {
    expect(corregirNombre("Dayfenix", "nombres")).toBe("Dayfenix");
    expect(corregirNombre("Zabaleta Ñustes", "apellidos")).toBe("Zabaleta Ñustes");
  });
});
