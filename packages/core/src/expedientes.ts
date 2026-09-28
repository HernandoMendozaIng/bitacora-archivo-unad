// Expedientes que Hernando dicta por voz mientras revisa cada caja, para
// despues pasarlos con calma a la base de datos oficial en Excel.
//
// Cada expediente sigue una secuencia fija de documentos. Decir "hasta el
// ICFES" es decir que tiene los cuatro; lo que falte se salta y lo que
// sigue sube de pagina; lo adicional va despues del ultimo de la secuencia.

export const SECUENCIA = ["Documento de identidad", "Diploma", "Acta", "ICFES"] as const;

export interface DocumentoExpediente {
  nombre: string;
  paginas: number;
}

export interface Expediente {
  id?: string;
  cajaId: string;
  cajaNumero: string;
  documento: string;
  apellidos: string;
  nombres: string;
  // Solo los que tiene, en el orden en que van en la carpeta.
  documentos: DocumentoExpediente[];
  creadoEn: string;
}

export interface DocumentoConPaginas extends DocumentoExpediente {
  desde: number;
  hasta: number;
}

// Cada documento empieza donde termino el anterior: si falta el diploma,
// el acta queda en la pagina 2.
export function paginar(documentos: DocumentoExpediente[]): DocumentoConPaginas[] {
  let siguiente = 1;
  return documentos.map((d) => {
    const desde = siguiente;
    siguiente += Math.max(1, d.paginas);
    return { ...d, desde, hasta: siguiente - 1 };
  });
}

export function textoPaginas(d: { desde: number; hasta: number }): string {
  return d.desde === d.hasta ? String(d.desde) : `${d.desde}–${d.hasta}`;
}

// Lo que va en cada pagina, para la tabla por paginas: la posicion 0 es la
// pagina 1. Un documento de varias paginas ocupa varias columnas; desde
// la segunda se marca como continuacion.
export function documentoPorPagina(documentos: DocumentoExpediente[]): { nombre: string; continua: boolean }[] {
  return paginar(documentos).flatMap((d) =>
    Array.from({ length: d.hasta - d.desde + 1 }, (_, i) => ({ nombre: d.nombre, continua: i > 0 })),
  );
}

// El lugar de un documento en la secuencia (0 a 3), o -1 si es adicional.
// "Diploma pregrado" ocupa el lugar del diploma.
export function posicionEnSecuencia(nombre: string): number {
  if (/^diploma\b/i.test(nombre)) return 1;
  return SECUENCIA.findIndex((s) => s.toLowerCase() === nombre.toLowerCase());
}

export function faltantes(documentos: DocumentoExpediente[]): string[] {
  const tiene = new Set(documentos.map((d) => posicionEnSecuencia(d.nombre)));
  return SECUENCIA.filter((_, i) => !tiene.has(i));
}

export function adicionales<T extends DocumentoExpediente>(documentos: T[]): T[] {
  return documentos.filter((d) => posicionEnSecuencia(d.nombre) === -1);
}

// Los de la secuencia en su orden y despues los adicionales en el orden en
// que se dictaron.
export function ordenarDocumentos(documentos: DocumentoExpediente[]): DocumentoExpediente[] {
  const deSecuencia = documentos
    .filter((d) => posicionEnSecuencia(d.nombre) >= 0)
    .sort((a, b) => posicionEnSecuencia(a.nombre) - posicionEnSecuencia(b.nombre));
  return [...deSecuencia, ...adicionales(documentos)];
}

// Los de la secuencia hasta el indicado (incluido), una pagina cada uno.
export function hastaDocumento(posicion: number, diploma = "Diploma"): DocumentoExpediente[] {
  return SECUENCIA.slice(0, posicion + 1).map((nombre) => ({ nombre: nombre === "Diploma" ? diploma : nombre, paginas: 1 }));
}

// ---------- Interpretacion del dictado ----------

// Dos versiones del mismo dictado con las mismas posiciones: "base"
// conserva las tildes (para nombres y documentos adicionales) y "plano" las
// quita (para reconocer palabras clave aunque el dictado las escriba mal).
function sinTildes(texto: string): string {
  return [...texto].map((c) => c.normalize("NFD").replace(/[\u0300-\u036f]/g, "")).join("");
}

function preparar(texto: string): { base: string; plano: string } {
  const base = texto.normalize("NFC").toLowerCase().replace(/[;:]/g, ",").replace(/\s+/g, " ").trim();
  return { base, plano: sinTildes(base) };
}

// Como lo escribe el reconocimiento de voz, no como deberia escribirse:
// "ICFES" suele salir "ice", "ife" o "saber once".
const ALIAS: { patron: RegExp; posicion: number }[] = [
  { patron: /\b(documento de identidad|cedula de ciudadania|cedula|tarjeta de identidad|identidad|documento)\b/, posicion: 0 },
  { patron: /\bdiploma\b/, posicion: 1 },
  { patron: /\b(acta de grado|acta)\b/, posicion: 2 },
  { patron: /\b(icfes|icfe|ifes|ife|ice|i c f e s|saber once|saber 11|pruebas? saber)\b/, posicion: 3 },
];

const NUMEROS: Record<string, number> = {
  un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
};
const CANTIDAD = "(\\d+|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)";
const PAGINAS = new RegExp(`\\b(?:de |con |en )?${CANTIDAD} (?:paginas?|hojas?|folios?)\\b`);

function aNumero(palabra: string): number {
  return /^\d+$/.test(palabra) ? Number(palabra) : NUMEROS[palabra] ?? 1;
}

// El documento que se nombra primero en el texto ("icfes diploma de
// pregrado" es el ICFES, no el diploma).
function posicionDe(texto: string): number {
  let mejor = { indice: Infinity, posicion: -1 };
  for (const { patron, posicion } of ALIAS) {
    const m = texto.match(patron);
    if (m && m.index! < mejor.indice) mejor = { indice: m.index!, posicion };
  }
  return mejor.posicion;
}

const MINUSCULAS = new Set(["de", "del", "la", "las", "los", "y"]);

function titulo(texto: string): string {
  return texto
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((p, i) => (i > 0 && MINUSCULAS.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(" ");
}

const CLAVES = /\b(hasta|faltan?|sin|adicional(?:es)?|ademas|completo|con todos? los documentos|tiene todo)\b/;

export interface Dictado {
  documento: string;
  apellidos: string;
  nombres: string;
  documentos: DocumentoExpediente[];
}

// Entiende un dictado como:
//   "1096372845 Mendoza Torres Hernando hasta el ICFES falta diploma
//    adicional certificado de notas dos paginas"
// Orden esperado: documento, apellidos, nombres y despues las palabras
// clave (hasta, falta/sin, adicional/ademas). Si no se dice "hasta", asumo
// la secuencia completa. Lo que no entienda se corrige en el formulario:
// esto solo ahorra escribir, no reemplaza revisar.
export function interpretarDictado(dictado: string): Dictado {
  const { base, plano: texto } = preparar(dictado);

  // Documento: el primer numero largo, aunque venga partido ("109 637 2845").
  const numero = texto.match(/\d[\d .]{3,}\d/);
  const documento = numero ? numero[0].replace(/\D/g, "") : "";
  const inicioNombre = numero ? numero.index! + numero[0].length : 0;

  // Nombre: todo lo que va antes de la primera palabra clave.
  const clave = texto.slice(inicioNombre).search(CLAVES);
  const finNombre = clave >= 0 ? inicioNombre + clave : texto.length;
  const parteNombre = base.slice(inicioNombre, finNombre).replace(/^[\s,.]+|[\s,.]+$/g, "");
  const resto = texto.slice(finNombre);
  const restoBase = base.slice(finNombre);
  const { apellidos, nombres } = partirNombre(parteNombre);

  // "Diploma pregrado" solo si lo digo explicitamente; si no, "Diploma".
  const diploma = /\bdiploma (de )?pregrado\b/.test(texto) ? "Diploma pregrado" : "Diploma";

  let documentos = hastaDocumento(SECUENCIA.length - 1, diploma);
  const hasta = resto.match(/\bhasta (?:el |la |los |las )?([a-z0-9 ]+?)(?=,|\b(?:faltan?|sin|adicional(?:es)?|ademas|y)\b|$)/);
  if (hasta) {
    const posicion = posicionDe(hasta[1]);
    if (posicion >= 0) documentos = hastaDocumento(posicion, diploma);
  }

  // Faltantes: "falta el diploma", "sin acta", "faltan diploma y acta".
  for (const m of resto.matchAll(/\b(?:faltan?|sin) ([a-z0-9 ,]+?)(?=\b(?:hasta|adicional(?:es)?|ademas)\b|$)/g)) {
    for (const parte of m[1].split(/,| y /)) {
      const posicion = posicionDe(parte);
      if (posicion >= 0) documentos = documentos.filter((d) => posicionEnSecuencia(d.nombre) !== posicion);
    }
  }

  // Paginas de los de la secuencia: "diploma dos paginas".
  documentos = documentos.map((d) => {
    const alias = ALIAS[posicionEnSecuencia(d.nombre)];
    const m = resto.match(new RegExp(`${alias.patron.source}(?: de pregrado| pregrado)? ${PAGINAS.source}`));
    return m ? { ...d, paginas: aNumero(m[m.length - 1]) } : d;
  });

  // Adicionales: "adicional certificado de notas dos paginas y carta".
  const extra = resto.match(/\b(?:adicional(?:es)?|ademas)(?: tiene)?(?: un| una| el| la)? (.+)$/);
  if (extra) {
    const desde = extra.index! + extra[0].length - extra[1].length;
    for (const parte of restoBase.slice(desde).split(/,| y (?=\p{L})/u)) {
      const limpia = parte.replace(/^\s*(un|una|el|la|los|las)\s+/, "").trim();
      if (!limpia) continue;
      const paginas = sinTildes(limpia).match(PAGINAS);
      const nombre = (paginas ? limpia.slice(0, paginas.index) + limpia.slice(paginas.index! + paginas[0].length) : limpia).trim();
      if (nombre) documentos.push({ nombre: nombre.charAt(0).toUpperCase() + nombre.slice(1), paginas: paginas ? aNumero(paginas[1]) : 1 });
    }
  }

  return { documento, apellidos, nombres, documentos: ordenarDocumentos(documentos) };
}

// "apellidos Mendoza Torres nombres Hernando" o "Mendoza Torres, Hernando".
// Sin pistas asumo dos apellidos y el resto nombres (lo normal en
// Colombia); si no es asi, se corrige en el formulario.
function partirNombre(texto: string): { apellidos: string; nombres: string } {
  const limpio = texto.replace(/^apellidos?\s+/, "");
  const conClave = limpio.match(/^(.*?)\s*,?\s*nombres?\s+(.*)$/);
  if (conClave) return { apellidos: titulo(conClave[1]), nombres: titulo(conClave[2]) };
  if (limpio.includes(",")) {
    const [a, ...n] = limpio.split(",");
    return { apellidos: titulo(a), nombres: titulo(n.join(" ")) };
  }
  const palabras = limpio.split(/\s+/).filter(Boolean);
  if (palabras.length <= 1) return { apellidos: titulo(limpio), nombres: "" };
  const corte = palabras.length === 2 ? 1 : 2;
  return { apellidos: titulo(palabras.slice(0, corte).join(" ")), nombres: titulo(palabras.slice(corte).join(" ")) };
}
