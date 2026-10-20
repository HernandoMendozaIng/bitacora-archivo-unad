import { paraBuscar, sinTildes } from "./texto";
import { APELLIDOS_COMUNES, NOMBRES_COMUNES } from "./nombresComunes";
import { SIN_CAJA, compararDocumento } from "./registro";
import type { DocumentoRegistro, ExpedienteBase } from "./registro";
// Expedientes que Hernando dicta por voz mientras revisa cada caja, para
// despues pasarlos con calma a la base de datos oficial en Excel.
//
// Cada expediente sigue una secuencia fija de documentos. Decir "hasta el
// ICFES" es decir que tiene los cuatro; lo que falte se salta y lo que
// sigue sube de pagina; lo adicional va despues del ultimo de la secuencia.

// El orden fijo de los documentos de un expediente. El de identidad va con
// el nombre que tiene en la lista de la base.
export const SECUENCIA = ["Copia de la cedula de ciudadanía", "Diploma de bachiller", "Acta de bachiller", "ICFES"] as const;

// El diploma y el acta son de bachiller salvo que se diga "pregrado"; si
// el expediente trae hoja de vida, son de pregrado (es un estudiante que ya
// tiene titulo profesional).
export type Nivel = "bachiller" | "pregrado";
const DIPLOMA = /^diploma( de)?( bachiller| pregrado)?$/i;
const ACTA = /^acta( de)?( bachiller| pregrado)?$/i;

// El nombre del documento en la posicion dada, segun el nivel (bachiller o pregrado).
export function nombreSecuencia(posicion: number, nivel: Nivel): string {
  if (posicion === 1) return `Diploma de ${nivel}`;
  if (posicion === 2) return `Acta de ${nivel}`;
  return SECUENCIA[posicion];
}

// Bachiller o pregrado segun los documentos del expediente.
export function nivelDe(documentos: DocumentoExpediente[]): Nivel {
  return documentos.some((d) => /pregrado|hoja de vida/i.test(d.nombre)) ? "pregrado" : "bachiller";
}

// Pone los documentos de la secuencia con su nombre de hoy: el diploma y el
// acta con su nivel correcto y el de identidad como "Copia de la cedula de
// ciudadanía" (sirve para los expedientes que se dictaron cuando decian solo
// "Diploma" y "Acta", o "Documento de identidad").
export function aplicarNivel(documentos: DocumentoExpediente[]): DocumentoExpediente[] {
  const nivel = nivelDe(documentos);
  return documentos.map((d) => {
    const p = posicionEnSecuencia(d.nombre);
    return p >= 0 && p <= 2 && d.nombre !== nombreSecuencia(p, nivel) ? { ...d, nombre: nombreSecuencia(p, nivel) } : d;
  });
}

// Un documento de un expediente dictado y cuantas paginas ocupa.
export interface DocumentoExpediente {
  nombre: string;
  paginas: number;
}

// Un expediente dictado por Hernando en una de sus cajas.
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

// Un documento con las paginas donde empieza y termina.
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

// "3" o "4–5" para mostrar en la tabla.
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
// Diploma y acta ocupan su lugar sean de bachiller o de pregrado ("Acta de
// matricula", en cambio, es un adicional).
export function posicionEnSecuencia(nombre: string): number {
  const n = nombre.trim();
  if (DIPLOMA.test(n)) return 1;
  if (ACTA.test(n)) return 2;
  if (/^icfes$/i.test(n)) return 3;
  // "Documento de identidad" es como se llamaba antes en la app.
  return /^(documento de identidad|copia de la c[eé]dula de ciudadan[ií]a)$/i.test(n) ? 0 : -1;
}

// Los documentos de la secuencia que no tiene el expediente.
export function faltantes(documentos: DocumentoExpediente[]): string[] {
  const tiene = new Set(documentos.map((d) => posicionEnSecuencia(d.nombre)));
  const nivel = nivelDe(documentos);
  return SECUENCIA.map((_, i) => nombreSecuencia(i, nivel)).filter((_, i) => !tiene.has(i));
}

// Los documentos que no son de la secuencia (Sisben, hoja de vida...).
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
export function hastaDocumento(posicion: number, nivel: Nivel = "bachiller"): DocumentoExpediente[] {
  return SECUENCIA.slice(0, posicion + 1).map((_, i) => ({ nombre: nombreSecuencia(i, nivel), paginas: 1 }));
}

// Cada expediente es una carpeta de la caja: si no cuadran, aviso cuantas
// faltan por registrar (o cuantas sobran, que suele ser un duplicado o un
// expediente en la caja equivocada).
export interface CuadreCarpetas {
  carpetas: number;
  registrados: number;
  faltan: number;
  sobran: number;
}

// Compara los expedientes registrados con las carpetas de la caja.
export function cuadreCarpetas(carpetas: number, registrados: number): CuadreCarpetas {
  return {
    carpetas,
    registrados,
    faltan: Math.max(0, carpetas - registrados),
    sobran: Math.max(0, registrados - carpetas),
  };
}

// El aviso para mostrar segun el cuadre (faltan, sobran o completa).
export function textoCuadre(c: CuadreCarpetas): string {
  if (c.faltan) {
    return `Faltan ${c.faltan} ${c.faltan === 1 ? "expediente" : "expedientes"} por registrar: la caja tiene ${c.carpetas} carpetas y llevas ${c.registrados}.`;
  }
  if (c.sobran) {
    return `Hay ${c.sobran} ${c.sobran === 1 ? "expediente" : "expedientes"} de más: la caja tiene ${c.carpetas} carpetas y hay ${c.registrados} registrados. Revisa si alguno está repetido o es de otra caja.`;
  }
  return `Completa: los ${c.registrados} expedientes coinciden con las ${c.carpetas} carpetas de la caja.`;
}

// Las tablas van del numero de documento mas bajo al mas alto. Comparo
// como numero (por largo y luego cifra a cifra) para que 9.876.543 quede
// antes que 1.096.372.845, sin pasar por Number con cedulas muy largas.
export function ordenarPorDocumento<T extends { documento: string }>(expedientes: T[]): T[] {
  return [...expedientes].sort((a, b) => compararDocumento(a.documento, b.documento));
}

// ---------- Interpretacion del dictado ----------

// Dos versiones del mismo dictado con las mismas posiciones: "base"
// conserva las tildes (para nombres y documentos adicionales) y "plano" las
// quita (para reconocer palabras clave aunque el dictado las escriba mal).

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

// Une los resultados del reconocimiento quitando lo repetido: si un trozo
// ya trae todo lo anterior al principio, lo reemplaza en vez de sumarse.
export function unirSinRepetir(trozos: string[]): string {
  let texto = "";
  for (const bruto of trozos) {
    const trozo = bruto.trim();
    if (!trozo) continue;
    const previo = texto.trim().toLowerCase();
    // Solo si es mas largo: dos trozos iguales seguidos ("dos", "dos") son
    // cifras repetidas de verdad al dictar cifra por cifra.
    if (previo && trozo.length > previo.length && trozo.toLowerCase().startsWith(previo)) texto = trozo;
    else texto = texto ? `${texto} ${trozo}` : trozo;
  }
  return texto;
}

// ---------- Numeros dictados en palabras ----------
//
// El reconocimiento de voz a veces escribe la cedula en palabras: cifra por
// cifra ("uno cero ocho dos..."), por grupos ("diez ochenta y dos ochenta y
// tres...") o como cantidad ("mil ochenta y dos millones ochocientos..."). Lo
// paso todo a cifras antes de interpretar.

const UNIDADES: Record<string, number> = {
  cero: 0, uno: 1, un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
};
const ESPECIALES: Record<string, number> = {
  diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18,
  diecinueve: 19, veinte: 20, veintiuno: 21, veintiun: 21, veintiuna: 21, veintidos: 22, veintitres: 23,
  veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
};
const DECENAS: Record<string, number> = {
  treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90,
};
const CENTENAS: Record<string, number> = {
  cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500,
  seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900,
};
const MULTIPLICADORES: Record<string, number> = { mil: 1_000, millon: 1_000_000, millones: 1_000_000 };

type Pieza =
  | { tipo: "cifra"; texto: string }
  | { tipo: "unidad" | "especial" | "decena" | "centena"; valor: number }
  | { tipo: "multiplicador"; valor: number }
  | { tipo: "y" };

function pieza(palabra: string): Pieza | null {
  const p = sinTildes(palabra.toLowerCase()).replace(/[,.;:]+$/, "");
  if (/^\d[\d.,]*$/.test(p)) return { tipo: "cifra", texto: p.replace(/\D/g, "") };
  if (p in UNIDADES) return { tipo: "unidad", valor: UNIDADES[p] };
  if (p in ESPECIALES) return { tipo: "especial", valor: ESPECIALES[p] };
  if (p in DECENAS) return { tipo: "decena", valor: DECENAS[p] };
  if (p in CENTENAS) return { tipo: "centena", valor: CENTENAS[p] };
  if (p in MULTIPLICADORES) return { tipo: "multiplicador", valor: MULTIPLICADORES[p] };
  if (p === "y") return { tipo: "y" };
  return null;
}

// Junta las piezas en grupos de menos de mil ("ochenta y dos" = 82,
// "ciento tres" = 103) y decide: con "mil"/"millones" es una cantidad; sin
// ellos, cada grupo son cifras seguidas ("diez ochenta y dos" = 1082).
function valorDeTramo(piezas: Pieza[]): string {
  const grupos: (number | string | "mil" | "millones")[] = [];
  let actual: { valor: number; ultimo: Pieza["tipo"] } | null = null;
  let esperaUnidad = false;
  const cerrar = () => {
    if (actual) grupos.push(actual.valor);
    actual = null;
  };
  for (const p of piezas) {
    if (p.tipo === "y") { esperaUnidad = actual?.ultimo === "decena"; continue; }
    if (p.tipo === "cifra") { cerrar(); grupos.push(p.texto); esperaUnidad = false; continue; }
    if (p.tipo === "multiplicador") { cerrar(); grupos.push(p.valor === 1000 ? "mil" : "millones"); continue; }
    const extiende =
      actual !== null &&
      ((actual.ultimo === "centena" && p.tipo !== "centena") ||
        (actual.ultimo === "decena" && p.tipo === "unidad" && esperaUnidad));
    if (extiende && actual) actual = { valor: actual.valor + p.valor, ultimo: p.tipo };
    else { cerrar(); actual = { valor: p.valor, ultimo: p.tipo }; }
    esperaUnidad = false;
  }
  cerrar();

  if (grupos.some((g) => g === "mil" || g === "millones")) {
    let total = 0;
    let parcial = 0;
    for (const g of grupos) {
      if (g === "millones") { total += (parcial || 1) * 1_000_000; parcial = 0; }
      else if (g === "mil") parcial = (parcial || 1) * 1000;
      else parcial += Number(g);
    }
    return String(total + parcial);
  }
  return grupos.map(String).join("");
}

// Cambia los numeros dictados en palabras por cifras: "uno cero ocho" -> "108".
export function numerosEnCifras(texto: string): string {
  const palabras = texto.split(/(\s+)/);
  const salida: string[] = [];
  let i = 0;
  while (i < palabras.length) {
    if (/^\s*$/.test(palabras[i])) { salida.push(palabras[i]); i++; continue; }
    // Busco el tramo mas largo de palabras-numero seguidas.
    let j = i;
    const piezas: Pieza[] = [];
    while (j < palabras.length) {
      if (/^\s+$/.test(palabras[j])) { j++; continue; }
      const p = pieza(palabras[j]);
      if (!p) break;
      piezas.push(p);
      j++;
    }
    while (j > i && /^\s+$/.test(palabras[j - 1])) j--;
    // Un "y" suelto al final no es parte del numero ("dos paginas y carta").
    while (piezas.length && piezas[piezas.length - 1].tipo === "y") {
      piezas.pop();
      j--;
      while (j > i && /^\s+$/.test(palabras[j - 1])) j--;
    }
    const soloArticulo = piezas.length === 1 && piezas[0].tipo === "unidad" && /^(un|una|uno)[,.]?$/i.test(palabras[i]);
    const conPalabras = piezas.some((p) => p.tipo !== "cifra" && p.tipo !== "y");
    if (piezas.length && conPalabras && !soloArticulo && piezas[0].tipo !== "y") {
      const fin = palabras[j - 1].match(/[,.;:]+$/)?.[0] ?? "";
      salida.push(valorDeTramo(piezas) + fin);
      i = j;
    } else {
      salida.push(palabras[i]);
      i++;
    }
  }
  return salida.join("");
}

// Lo que se saca de un dictado: documento, apellidos, nombres y documentos.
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
// El nombre de la lista de la base (hoja Listas) que corresponde a lo
// dictado: igual (sin contar tildes, mayusculas ni "Copia"), o el UNICO que
// contiene todas las palabras dictadas ("sisben" -> "Certificado SISBEN").
// Si hay varios posibles o ninguno, se deja lo dictado.
export function aCatalogo(nombre: string, catalogo: string[] = []): string {
  if (!catalogo.length) return nombre;
  const q = paraBuscar(nombre);
  const sinCopia = (c: string) => paraBuscar(c).replace(/^copia (de )?(la |el )?/, "");
  const exacto = catalogo.find((c) => paraBuscar(c) === q || sinCopia(c) === q);
  if (exacto) return exacto.trim();
  const palabras = q.split(" ").filter((p) => p.length > 2 && !["del", "las", "los"].includes(p));
  if (!palabras.length) return nombre;
  const posibles = catalogo.filter((c) => palabras.every((p) => paraBuscar(c).includes(p)));
  return posibles.length === 1 ? posibles[0].trim() : nombre;
}

// Los documentos adicionales que no estan en la lista de la base (sin
// contar tildes, mayusculas ni "Copia"), sin repetir. Los de la secuencia
// (identidad, diploma, acta, ICFES) nunca cuentan como nuevos.
export function nuevosParaCatalogo(documentos: DocumentoExpediente[], catalogo: string[]): string[] {
  const conocidos = new Set(catalogo.flatMap((c) => [paraBuscar(c), paraBuscar(c).replace(/^copia (de )?(la |el )?/, "")]));
  const nuevos = new Map<string, string>();
  for (const { nombre } of documentos) {
    const clave = paraBuscar(nombre);
    if (clave && posicionEnSecuencia(nombre) < 0 && !conocidos.has(clave) && !nuevos.has(clave)) nuevos.set(clave, nombre.trim());
  }
  return [...nuevos.values()];
}

// "sisben y hoja de vida" son dos documentos, pero "paz y salvo" (o
// cualquier nombre de la lista que lleve "y") es uno solo.
const CON_Y = ["paz y salvo"];
function separarPorY(texto: string, catalogo: string[]): string[] {
  const compuestos = [...CON_Y, ...catalogo.map(paraBuscar).filter((c) => c.includes(" y "))];
  const piezas = texto.split(/ y (?=\p{L})/u);
  const salida = [piezas[0]];
  for (const pieza of piezas.slice(1)) {
    const union = `${paraBuscar(salida[salida.length - 1]).split(" ").pop()} y ${paraBuscar(pieza).split(" ")[0]}`;
    if (compuestos.some((c) => c.includes(union))) salida[salida.length - 1] += ` y ${pieza}`;
    else salida.push(pieza);
  }
  return salida;
}

export function interpretarDictado(dictado: string, catalogo: string[] = []): Dictado {
  const { base, plano: texto } = preparar(numerosEnCifras(dictado));

  // Documento: el primer numero largo, aunque venga partido ("109 637 2845")
  // o con separadores ("1.096.372.845", "1,096,372,845").
  const numero = texto.match(/\d[\d .,-]{3,}\d/);
  const documento = numero ? numero[0].replace(/\D/g, "") : "";
  const inicioNumero = numero ? numero.index! : 0;
  const finNumero = numero ? inicioNumero + numero[0].length : 0;

  // Nombre: lo que va entre el numero y la primera palabra clave. Si lo
  // dije antes del numero ("Mendoza Torres Hernando cedula 1082..."), uso eso.
  const clave = texto.slice(finNumero).search(CLAVES);
  const finNombre = clave >= 0 ? finNumero + clave : texto.length;
  const limpiarNombre = (t: string) =>
    t
      .replace(/(^|\s)(n[uú]mero de |el |la )?(documento de identidad|documento|c[eé]dula de ciudadan[ií]a|c[eé]dula|tarjeta de identidad|c\.? ?c\.?|n[uú]mero)(?=\s|$)/g, " ")
      .replace(/^[\s,.-]+|[\s,.-]+$/g, "");
  const despues = limpiarNombre(base.slice(finNumero, finNombre));
  const antes = numero ? limpiarNombre(base.slice(0, inicioNumero)) : "";
  const parteNombre = despues || antes;
  const resto = texto.slice(finNombre);
  const restoBase = base.slice(finNombre);
  const { apellidos, nombres } = partirNombre(parteNombre);

  // De bachiller, salvo que se diga "pregrado" (o que traiga hoja de vida,
  // que se revisa al final con aplicarNivel).
  const nivel: Nivel = /\bpregrado\b/.test(texto) ? "pregrado" : "bachiller";

  let documentos = hastaDocumento(SECUENCIA.length - 1, nivel);
  const hasta = resto.match(/\bhasta (?:el |la |los |las )?([a-z0-9 ]+?)(?=,|\b(?:faltan?|sin|adicional(?:es)?|ademas|y)\b|$)/);
  if (hasta) {
    const posicion = posicionDe(hasta[1]);
    if (posicion >= 0) documentos = hastaDocumento(posicion, nivel);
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
    const m = resto.match(new RegExp(`${alias.patron.source}(?: de pregrado| pregrado| de bachiller| bachiller)? ${PAGINAS.source}`));
    return m ? { ...d, paginas: aNumero(m[m.length - 1]) } : d;
  });

  // Adicionales: "adicional certificado de notas dos paginas y carta".
  const extra = resto.match(/\b(?:adicional(?:es)?|ademas)(?: tiene)?(?: un| una| el| la)? (.+)$/);
  if (extra) {
    const desde = extra.index! + extra[0].length - extra[1].length;
    // Cada "adicional" (o "ademas") empieza otro documento: "adicional
    // sisben adicional hoja de vida" son dos.
    const partes = restoBase
      .slice(desde)
      .split(/,|\s(?:adicional(?:es)?|adem[aá]s)(?:\s+tiene)?(?:\s+(?:un|una|el|la))?(?=\s)/iu)
      .flatMap((p) => separarPorY(p, catalogo));
    for (const parte of partes) {
      const limpia = parte.replace(/^\s*(un|una|el|la|los|las)\s+/, "").trim();
      if (!limpia) continue;
      const paginas = sinTildes(limpia).match(PAGINAS);
      const nombre = (paginas ? limpia.slice(0, paginas.index) + limpia.slice(paginas.index! + paginas[0].length) : limpia).trim();
      if (nombre) {
        documentos.push({
          nombre: aCatalogo(nombre.charAt(0).toUpperCase() + nombre.slice(1), catalogo),
          paginas: paginas ? aNumero(paginas[1]) : 1,
        });
      }
    }
  }

  return { documento, apellidos, nombres, documentos: aplicarNivel(ordenarDocumentos(documentos)) };
}

// ---------- Codigo de barras de la cedula ----------

export interface DatosCedula {
  documento: string;
  apellidos: string;
  nombres: string;
}

// El PDF417 del reverso de la cedula amarilla (y de la tarjeta de
// identidad) guarda cada dato en posiciones fijas, rellenas con ceros al
// final y el numero con ceros a la izquierda. La cedula digital trae un QR
// cifrado: esa no se puede leer.
const CAMPOS_CEDULA = { documento: [48, 58], apellido1: [58, 81], apellido2: [81, 104], nombre1: [104, 127], nombre2: [127, 150] };

export function leerCodigoCedula(bytes: Uint8Array): DatosCedula | null {
  if (bytes.length < 150) return null;
  const latin = new TextDecoder("latin1");
  const campo = ([desde, hasta]: number[]) =>
    latin.decode(bytes.slice(desde, hasta)).replace(/[^A-Za-zÑñÁÉÍÓÚÜáéíóúü0-9]+/g, " ").trim().toLowerCase();
  const documento = campo(CAMPOS_CEDULA.documento).replace(/^0+/, "");
  const apellido1 = campo(CAMPOS_CEDULA.apellido1);
  if (!/^\d{5,11}$/.test(documento) || !apellido1 || /\d/.test(apellido1)) return null;
  return {
    documento,
    apellidos: titulo(`${apellido1} ${campo(CAMPOS_CEDULA.apellido2)}`),
    nombres: titulo(`${campo(CAMPOS_CEDULA.nombre1)} ${campo(CAMPOS_CEDULA.nombre2)}`),
  };
}

// El frente de la cedula amarilla (o su fotocopia) leido con OCR: el numero,
// debajo los apellidos y debajo los nombres, cada uno con su rotulo debajo.
// El OCR mete ruido (la firma, el fondo de seguridad), asi que de cada renglon
// tomo solo el tramo mas largo de palabras en mayuscula y descarto los
// rotulos, aunque vengan mal leidos ("NDMBRES").
const ROTULOS_CEDULA = [
  "REPUBLICA", "COLOMBIA", "IDENTIFICACION", "PERSONAL", "CEDULA", "CIUDADANIA", "NUMERO",
  "APELLIDOS", "NOMBRES", "FIRMA", "FECHA", "NACIMIENTO", "LUGAR", "ESTATURA", "SEXO", "EXPEDICION",
];
const CONECTORES = new Set(["DE", "DEL", "LA", "LAS", "LOS"]);

function distancia(a: string, b: string): number {
  const fila = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = fila[0];
    fila[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const arriba = fila[j];
      fila[j] = Math.min(fila[j] + 1, fila[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = arriba;
    }
  }
  return fila[b.length];
}

function esRotulo(palabra: string): boolean {
  const p = sinTildes(palabra);
  return ROTULOS_CEDULA.some((r) => distancia(p, r) <= (r.length > 6 ? 2 : 1));
}

// La palabra cuenta si tiene tres letras o mas (o es "de", "la"...), no es
// un rotulo y no es ruido de una sola letra repetida ("AAA").
function palabraDeNombre(palabra: string): boolean {
  if (CONECTORES.has(palabra)) return true;
  return palabra.length >= 3 && !/^(.)\1+$/.test(palabra) && !esRotulo(palabra);
}

// "FERNANDEZ MONTAÑO" -> "Fernandez Montaño".
export function nombrePropio(texto: string): string {
  return titulo(texto.toLowerCase());
}

export function tramoDeNombre(renglon: string): string {
  let mejor = "";
  for (const m of renglon.matchAll(/[A-ZÑÁÉÍÓÚÜ]+(?:\s+[A-ZÑÁÉÍÓÚÜ]+)*/g)) {
    const tramos: string[][] = [[]];
    for (const p of m[0].split(/\s+/)) {
      if (palabraDeNombre(p)) tramos[tramos.length - 1].push(p);
      else tramos.push([]);
    }
    for (const t of tramos) {
      // "De la Hoz" empieza con conectores; al final sobran.
      while (CONECTORES.has(t[t.length - 1])) t.pop();
      if (t.every((p) => CONECTORES.has(p))) continue;
      const texto = t.join(" ");
      if (texto.replace(/\s/g, "").length >= 3 && texto.length > mejor.length) mejor = texto;
    }
  }
  return mejor;
}

// Cada valor va encima de su rotulo: los apellidos entre el numero y
// "APELLIDOS", los nombres entre "APELLIDOS" y "NOMBRES". En cada tramo me
// quedo con el renglon de mas letras (el ruido suele ser corto). Si el OCR
// no vio los rotulos, tomo los dos primeros renglones con nombre.
function tieneRotulo(renglon: string, rotulo: string): boolean {
  return (renglon.match(/[A-ZÑÁÉÍÓÚÜ]{4,}/g) ?? []).some((p) => distancia(sinTildes(p), rotulo) <= 2);
}

export function leerFrenteCedula(texto: string): DatosCedula | null {
  const renglones = texto.split(/\n/);
  // Si no se ve ningun rotulo de la cedula, el texto es ruido (por ejemplo,
  // la foto de lado): no invento un numero con lo que salga.
  if (!renglones.some((r) => ["COLOMBIA", "CIUDADANIA", "APELLIDOS", "NOMBRES"].some((rotulo) => tieneRotulo(r, rotulo)))) return null;
  const numero = /\d{1,3}(?:[.,:;' ]?\d{3}){2,3}|\d{6,10}/;
  const conNumero = renglones.findIndex((r) => numero.test(r));
  if (conNumero < 0) return null;
  const documento = renglones[conNumero].match(numero)![0].replace(/\D/g, "");
  if (documento.length < 6 || documento.length > 10) return null;

  const despues = renglones.slice(conNumero + 1, conNumero + 12).map((r) => ({ r, tramo: tramoDeNombre(r) }));
  const rotuloApellidos = despues.findIndex((x) => tieneRotulo(x.r, "APELLIDOS"));
  const rotuloNombres = despues.findIndex((x, i) => i > rotuloApellidos && tieneRotulo(x.r, "NOMBRES"));
  const masLargo = (tramo: typeof despues) =>
    tramo.reduce((mejor, x) => (x.tramo.replace(/\s/g, "").length > mejor.replace(/\s/g, "").length ? x.tramo : mejor), "");
  let apellidos: string;
  let nombres: string;
  if (rotuloApellidos >= 0) {
    apellidos = masLargo(despues.slice(0, rotuloApellidos));
    nombres = masLargo(despues.slice(rotuloApellidos + 1, rotuloNombres >= 0 ? rotuloNombres : rotuloApellidos + 4));
  } else {
    [apellidos = "", nombres = ""] = despues.map((x) => x.tramo).filter(Boolean);
  }
  const formato = (t: string) => (t ? titulo(t.toLowerCase()) : "");
  return { documento, apellidos: formato(apellidos), nombres: formato(nombres) };
}

// Varias lecturas OCR de la misma foto. El numero: el que mas se repite.
// Apellidos y nombres: la lectura que mas se parece a todas las demas (las
// lecturas con ruido distinto se cancelan entre si), y si empatan la que
// mas se repite y despues la mas larga.
export function votarLecturas(lecturas: DatosCedula[]): DatosCedula | null {
  if (!lecturas.length) return null;
  const masRepetido = (valores: string[]) => {
    const cuenta = new Map<string, number>();
    for (const v of valores) if (v) cuenta.set(v, (cuenta.get(v) ?? 0) + 1);
    let mejor = "";
    for (const [v, n] of cuenta) {
      const nm = cuenta.get(mejor) ?? 0;
      if (n > nm || (n === nm && v.replace(/\s/g, "").length > mejor.replace(/\s/g, "").length)) mejor = v;
    }
    return mejor;
  };
  // Si alguna lectura es toda de nombres conocidos, elijo entre esas: una
  // lectura limpia gana aunque el mismo error se repita en otras.
  const consenso = (valores: string[], tipo: "nombres" | "apellidos") => {
    const llenos = valores.filter(Boolean);
    // Solo cuentan las conocidas con tantas palabras como suelen traer las
    // lecturas: "Carolina" sola no le gana a "Keidy Carolina".
    const palabras = (v: string) => v.split(/\s+/).length;
    const cuantas = new Map<number, number>();
    for (const v of llenos) cuantas.set(palabras(v), (cuantas.get(palabras(v)) ?? 0) + 1);
    const usual = [...cuantas].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? 0;
    const conocidas = llenos.filter((v) => palabras(v) >= usual && sonConocidas(v, tipo));
    let mejor = "";
    let mejorSuma = Infinity;
    for (const v of conocidas.length ? conocidas : llenos) {
      const suma = llenos.reduce((t, o) => t + distancia(v.toUpperCase(), o.toUpperCase()), 0);
      const empate = suma === mejorSuma && (llenos.filter((o) => o === v).length > llenos.filter((o) => o === mejor).length || v.length > mejor.length);
      if (suma < mejorSuma || empate) {
        mejor = v;
        mejorSuma = suma;
      }
    }
    return mejor;
  };
  return {
    documento: masRepetido(lecturas.map((l) => l.documento)),
    apellidos: consenso(lecturas.map((l) => l.apellidos), "apellidos"),
    nombres: consenso(lecturas.map((l) => l.nombres), "nombres"),
  };
}

// Corrige con la lista de nombres y apellidos comunes las letras que el OCR
// leyo mal: cada palabra que no esta en la lista pasa a la mas parecida si
// la diferencia es de una letra (dos en palabras largas) y no hay otra igual
// de cerca. Tambien separa dos palabras que salieron pegadas
// ("KEVINDAVID"). Lo que no se parece a nada de la lista queda como se leyo.
const LISTAS = {
  nombres: new Set(NOMBRES_COMUNES.split(/\s+/).filter(Boolean)),
  apellidos: new Set(APELLIDOS_COMUNES.split(/\s+/).filter(Boolean)),
};

function sonConocidas(texto: string, tipo: "nombres" | "apellidos"): boolean {
  return texto
    .toUpperCase()
    .split(/\s+/)
    .every((p) => CONECTORES.has(p) || LISTAS[tipo].has(sinTildes(p.replace(/Ñ/g, "\u0000")).replace(/\u0000/g, "Ñ")));
}

function masParecida(palabra: string, lista: Set<string>): string | null {
  if (lista.has(palabra)) return palabra;
  const tope = palabra.length >= 7 ? 2 : palabra.length >= 4 ? 1 : 0;
  let mejor: string | null = null;
  let mejorD = tope + 1;
  let unica = true;
  for (const candidata of lista) {
    if (Math.abs(candidata.length - palabra.length) > tope) continue;
    const d = distancia(palabra, candidata);
    if (d < mejorD) {
      mejor = candidata;
      mejorD = d;
      unica = true;
    } else if (d === mejorD) unica = false;
  }
  return mejor && unica ? mejor : null;
}

export function corregirNombre(texto: string, tipo: "nombres" | "apellidos"): string {
  const lista = LISTAS[tipo];
  const palabras = texto.toUpperCase().split(/\s+/).filter(Boolean);
  const salida: string[] = [];
  for (const p of palabras) {
    const plana = sinTildes(p.replace(/Ñ/g, "\u0000")).replace(/\u0000/g, "Ñ");
    if (CONECTORES.has(plana) || plana.length < 3) {
      salida.push(plana);
      continue;
    }
    const directa = masParecida(plana, lista);
    if (directa) {
      salida.push(directa);
      continue;
    }
    // Dos palabras pegadas: las dos mitades tienen que parecerse a la lista.
    let partida: string[] | null = null;
    for (let i = 3; i <= plana.length - 3 && !partida; i++) {
      const a = masParecida(plana.slice(0, i), lista);
      const b = masParecida(plana.slice(i), lista);
      if (a && b) partida = [a, b];
    }
    salida.push(...(partida ?? [plana]));
  }
  return nombrePropio(salida.join(" "));
}

// Lo escaneado entra al cuadro del dictado como si se hubiera dicho, con la
// coma entre apellidos y nombres para que se repartan bien; despues se
// sigue dictando o escribiendo los documentos.
export function dictadoDeCedula(datos: DatosCedula): string {
  return `${datos.documento} ${datos.apellidos}, ${datos.nombres}`;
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

// ---------- Exportacion a RegistroDoc ----------

// El lugar en la secuencia de un tipo documental de la base ("Copia de la
// cedula de ciudadania" es el documento de identidad), o -1 si es otro.
function posicionDeTipo(tipo: string): number {
  const t = paraBuscar(tipo);
  if (/cedula|tarjeta de identidad|documento de identidad/.test(t)) return 0;
  if (/\bdiploma\b/.test(t)) return 1;
  if (/\bacta de (grado|bachiller|pregrado)/.test(t)) return 2;
  return /icfes|examen de estado|saber 11|saber once/.test(t) ? 3 : -1;
}

// Los documentos dictados como van en el RegistroDoc: el folio sale de las
// paginas ("2-3") y, si la base ya tenia ese documento, se conservan su
// nombre de la lista y su fecha. Lo que no estaba en la base toma el nombre
// de la lista si hay uno solo que le corresponda.
export function documentosDictados(
  dictados: DocumentoExpediente[],
  enBase: DocumentoRegistro[] = [],
  catalogo: string[] = [],
): DocumentoRegistro[] {
  const libres = [...enBase];
  return paginar(dictados).map((d) => {
    const posicion = posicionEnSecuencia(d.nombre);
    const pregrado = /pregrado/i.test(d.nombre);
    const i = libres.findIndex((b) =>
      posicion >= 0
        ? posicionDeTipo(b.tipo) === posicion && (posicion === 0 || posicion === 3 || /pregrado/i.test(b.tipo) === pregrado)
        : paraBuscar(b.tipo) === paraBuscar(aCatalogo(d.nombre, catalogo)),
    );
    const previo = i >= 0 ? libres.splice(i, 1)[0] : undefined;
    return {
      fecha: previo?.fecha ?? null,
      tipo: previo?.tipo ?? aCatalogo(d.nombre, catalogo),
      folio: d.desde === d.hasta ? String(d.desde) : `${d.desde}-${d.hasta}`,
    };
  });
}

// Lo minimo de la caja para ubicar en ella un expediente dictado.
type CajaDictado = { numero: string; clasificacion: string | null };

// Lo que va en Observaciones por los documentos de la secuencia que no
// estan en la carpeta: "Falta documento Diploma de bachiller". Se suma a lo
// que ya decia la observacion, sin repetirlo.
export function observacionFaltantes(documentos: DocumentoExpediente[], previa: string | null = null): string | null {
  const partes = (previa ?? "").split(";").map((p) => p.trim()).filter(Boolean);
  for (const nombre of faltantes(documentos)) {
    const nota = `Falta documento ${nombre}`;
    if (!partes.some((p) => paraBuscar(p) === paraBuscar(nota))) partes.push(nota);
  }
  return partes.join("; ") || null;
}

// La fila de RegistroDoc de un expediente dictado: los datos de la base (si
// esta) con la caja donde quedo y los documentos y folios que se dictaron;
// lo que falta queda en Observaciones. Si no esta en la base, la fila sale
// solo con lo dictado.
export function filaDictada(d: Expediente, caja: CajaDictado, enBase?: ExpedienteBase, catalogo: string[] = []): ExpedienteBase {
  const clasificacionCaja = caja.clasificacion === "ACTIVA" || caja.clasificacion === "INACTIVA" ? caja.clasificacion : null;
  const [apellido1 = "", ...otros] = d.apellidos.trim().split(/\s+/);
  const base: ExpedienteBase = enBase ?? {
    documento: d.documento,
    nombre: d.nombres.toUpperCase(),
    apellido1: apellido1.toUpperCase(),
    apellido2: otros.join(" ").toUpperCase(),
    programa: null,
    periodoIngreso: null,
    estado: null,
    observaciones: null,
    tipoSoporte: null,
    deposito: null,
    estante: null,
    cara: null,
    bandeja: null,
    caja: null,
    carpeta: null,
    documentos: [],
    revisado: false,
    cajaOrigen: SIN_CAJA,
    unido: false,
    actualizadoEn: null,
    actualizadoPor: null,
  };
  return {
    ...base,
    caja: caja.numero,
    clasificacionCaja,
    revisado: true,
    observaciones: observacionFaltantes(d.documentos, base.observaciones),
    documentos: documentosDictados(aplicarNivel(d.documentos), base.documentos, catalogo),
  };
}

// Lo que se exporta de unas cajas: sus expedientes dictados (con los
// documentos y folios dictados) y, ademas, los que la base ya tiene
// anotados en esas cajas aunque no se hayan dictado aqui.
export function filasParaExportar(
  cajas: (CajaDictado & { id?: string })[],
  dictados: Expediente[],
  base: ExpedienteBase[],
  catalogo: string[] = [],
): ExpedienteBase[] {
  const porDocumento = new Map(base.map((e) => [e.documento, e]));
  const filas = new Map<string, ExpedienteBase>();
  for (const e of base) {
    if (cajas.some((c) => e.caja === c.numero && e.clasificacionCaja === c.clasificacion)) filas.set(e.documento, e);
  }
  for (const d of dictados) {
    const caja = cajas.find((c) => c.id === d.cajaId);
    if (caja) filas.set(d.documento, filaDictada(d, caja, porDocumento.get(d.documento), catalogo));
  }
  return [...filas.values()];
}
