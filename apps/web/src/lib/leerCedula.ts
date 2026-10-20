import { corregirNombre, leerCodigoCedula, leerFrenteCedula, nombrePropio, tramoDeNombre, votarLecturas, type DatosCedula } from "@bitacora/core";
import type { Scheduler } from "tesseract.js";

// Lee una foto de la cedula por cualquiera de sus caras: el reverso por el
// codigo de barras (PDF417) y el frente, o su fotocopia en la carpeta, por
// el texto impreso (OCR). La foto no se guarda: solo se analiza aqui.

type LectorCodigo = (imagen: ImageData) => Promise<{ bytes: Uint8Array }[]>;

// Los dos lectores pesan (WebAssembly y el idioma español del OCR): se
// descargan la primera vez que se abre el escaner y quedan listos para los
// siguientes. El navegador guarda el idioma, asi que la descarga es una vez.
let lectorCodigo: Promise<LectorCodigo> | null = null;
let lectorTexto: Promise<Scheduler> | null = null;

function cargarCodigo(): Promise<LectorCodigo> {
  lectorCodigo ??= Promise.all([import("zxing-wasm/reader"), import("zxing-wasm/reader/zxing_reader.wasm?url")]).then(
    ([zxing, { default: wasm }]) => {
      zxing.prepareZXingModule({ overrides: { locateFile: (ruta: string, prefijo: string) => (ruta.endsWith(".wasm") ? wasm : prefijo + ruta) } });
      return (imagen) => zxing.readBarcodes(imagen, { formats: ["PDF417"], tryHarder: true, maxNumberOfSymbols: 1 });
    },
  );
  lectorCodigo.catch(() => (lectorCodigo = null));
  return lectorCodigo;
}

// Dos lectores de texto en paralelo (el celular tiene varios nucleos): asi
// caben el doble de pasadas en los 5 segundos.
function cargarTexto(): Promise<Scheduler> {
  lectorTexto ??= import("tesseract.js").then(async ({ createScheduler, createWorker, PSM }) => {
    const planificador = createScheduler();
    const workers = await Promise.all([createWorker("spa", 1), createWorker("spa", 1)]);
    for (const worker of workers) {
      // Un solo bloque de texto: asi sale renglon por renglon (numero,
      // apellidos, nombres) en vez de partirse en columnas.
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
      planificador.addWorker(worker);
    }
    return planificador;
  });
  lectorTexto.catch(() => (lectorTexto = null));
  return lectorTexto;
}

export function prepararLectores(): Promise<unknown> {
  return Promise.all([cargarCodigo(), cargarTexto()]);
}

// La imagen girada y reducida a lo mas `maximo` pixeles de lado. Con
// `umbral` queda solo la tinta mas oscura en negro y el resto en blanco: se
// van el fondo gris de seguridad y buena parte de la firma, que tapan los
// nombres en las fotocopias.
function lienzo(fuente: CanvasImageSource, ancho: number, alto: number, grados: number, maximo: number, umbral = 0): HTMLCanvasElement {
  const escala = Math.min(1, maximo / Math.max(ancho, alto));
  const w = Math.round(ancho * escala);
  const h = Math.round(alto * escala);
  const c = document.createElement("canvas");
  const derecho = grados % 180 === 0;
  c.width = derecho ? w : h;
  c.height = derecho ? h : w;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.translate(c.width / 2, c.height / 2);
  g.rotate((grados * Math.PI) / 180);
  g.drawImage(fuente, -w / 2, -h / 2, w, h);
  if (umbral) umbralizar(c, umbral);
  return c;
}

function umbralizar(c: HTMLCanvasElement, umbral: number) {
  const g = c.getContext("2d", { willReadFrequently: true })!;
  const datos = g.getImageData(0, 0, c.width, c.height);
  const p = datos.data;
  for (let i = 0; i < p.length; i += 4) {
    const v = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2] < umbral ? 0 : 255;
    p[i] = p[i + 1] = p[i + 2] = v;
  }
  g.putImageData(datos, 0, 0);
}

type Renglon = { texto: string; caja: { x0: number; y0: number; x1: number; y1: number } };

const NUMERO = /\d{1,3}(?:[.,:;' ]?\d{3}){2,3}/;

// La zona de los nombres: desde debajo del renglon de los apellidos hasta
// unas tres alturas de letra mas abajo, desde el mismo margen izquierdo. La
// corto de la imagen a mas resolucion (`f` pasa de la caja de la pasada a
// esa imagen), aumentada para que la letra mida unos 60 px y limpiada con
// `umbral`.
function recorteNombres(imagen: HTMLCanvasElement, caja: Renglon["caja"], f: number, umbral: number): HTMLCanvasElement | null {
  const alto = (caja.y1 - caja.y0) * f;
  if (alto < 6) return null;
  const izquierda = caja.x0 * f;
  const x0 = Math.max(0, izquierda - alto * 0.5);
  const x1 = Math.min(imagen.width, izquierda + Math.max((caja.x1 - caja.x0) * f * 1.6, alto * 14));
  const y0 = Math.min(imagen.height, caja.y1 * f + alto * 0.25);
  const y1 = Math.min(imagen.height, caja.y1 * f + alto * 3.2);
  if (x1 - x0 < 10 || y1 - y0 < 10) return null;
  const z = Math.min(3, 60 / alto);
  const c = document.createElement("canvas");
  c.width = Math.round((x1 - x0) * z);
  c.height = Math.round((y1 - y0) * z);
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(imagen, x0, y0, x1 - x0, y1 - y0, 0, 0, c.width, c.height);
  if (umbral) umbralizar(c, umbral);
  return c;
}

// Limpiezas de los recortes de los nombres: gris sin tocar y varios
// umbrales. Los recortes son pequeños y se leen rapido, asi que caben
// muchos en el tiempo; cada uno deja distinto ruido de la firma.
const UMBRALES_NOMBRES = [125, 0, 110, 140, 95, 160];

const ROTULOS = /COLOMBIA|REP[UÚ]BLICA|C[EÉ]DULA|CIUDADAN|IDENTIFICACI|APELLIDOS|NOMBRES/;

// Las pasadas finas, de dos en dos (una por lector), de las que mejor
// leyeron las fotocopias de prueba a las que menos; se hacen las que quepan
// en el tiempo.
const PASADAS: [maximo: number, umbral: number][][] = [
  [[1600, 120], [1600, 90]],
  [[1200, 120], [1400, 105]],
];

export interface Lectura {
  datos: DatosCedula | null;
  // Se encontro un codigo de barras que no es el de una cedula.
  otroCodigo: boolean;
}

// Primero el codigo de barras (es rapido y exacto); si no hay, el texto:
// una pasada rapida en cada giro para saber hacia donde quedo la cedula (en
// las carpetas la fotocopia suele estar de lado) y despues pasadas finas en
// ese giro hasta el limite de tiempo. Cada campo sale de votar entre todas.
export async function leerCedula(fuente: CanvasImageSource, ancho: number, alto: number, limite: number): Promise<Lectura> {
  const [leerCodigo, ocr] = await Promise.all([cargarCodigo(), cargarTexto()]);

  const completo = lienzo(fuente, ancho, alto, 0, 2500);
  const [codigo] = await leerCodigo(completo.getContext("2d")!.getImageData(0, 0, completo.width, completo.height)).catch(() => []);
  if (codigo) {
    const datos = leerCodigoCedula(codigo.bytes);
    if (datos) return { datos, otroCodigo: false };
  }

  const lecturas: DatosCedula[] = [];
  const conRenglones: { ancho: number; renglones: Renglon[] }[] = [];
  const agregar = (d: DatosCedula) =>
    lecturas.push({ ...d, apellidos: corregirNombre(d.apellidos, "apellidos"), nombres: corregirNombre(d.nombres, "nombres") });
  const leerTexto = async (grados: number, maximo: number, umbral = 0) => {
    const imagen = lienzo(fuente, ancho, alto, grados, maximo, umbral);
    const { data } = await ocr.addJob("recognize", imagen, {}, { blocks: true });
    const datos = leerFrenteCedula(data.text);
    if (datos) {
      agregar(datos);
      const renglones = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines)).map((l) => ({ texto: l.text, caja: l.bbox }));
      conRenglones.push({ ancho: imagen.width, renglones });
    }
    return ROTULOS.test(data.text);
  };

  // Derecha y de lado a la vez; al reves solo si ninguna mostro rotulos.
  const [derecha, deLado] = await Promise.all([leerTexto(0, 800), leerTexto(270, 800)]);
  const giro = derecha ? 0 : deLado ? 270 : (await leerTexto(90, 800)) ? 90 : null;
  if (giro !== null) {
    for (const [i, tanda] of PASADAS.entries()) {
      // Una tanda tarda alrededor de segundo y medio: no empiezo otra si ya
      // no alcanza (la primera se hace siempre).
      if (i > 0 && Date.now() + 1500 > limite) break;
      await Promise.all(tanda.map(([maximo, umbral]) => leerTexto(giro, maximo, umbral)));
      // Si dos pasadas ya coinciden en todo, no hace falta seguir.
      const votos = votarLecturas(lecturas);
      if (votos?.nombres && lecturas.filter((l) => l.documento === votos.documento && l.apellidos === votos.apellidos && l.nombres === votos.nombres).length >= 2) break;
    }
  }
  // Los nombres van debajo de los apellidos, justo donde pasa la firma, y
  // el OCR de la cedula entera a veces ni los devuelve. Los leo aparte en
  // recortes de esa zona, a mas resolucion y con varias limpiezas: cada una
  // deja distinto ruido de la firma y el consenso lo descarta.
  const base = votarLecturas(lecturas);
  if (giro !== null && base) {
    const grande = lienzo(fuente, ancho, alto, giro, 3200);
    const anclas = conRenglones
      .map(({ ancho: w, renglones }) => {
        const conNumero = renglones.findIndex((r) => NUMERO.test(r.texto));
        const apellidos = conNumero >= 0 ? renglones.slice(conNumero + 1).find((r) => tramoDeNombre(r.texto)) : undefined;
        return apellidos && { caja: apellidos.caja, f: grande.width / w };
      })
      .filter((a) => !!a)
      .slice(0, 2);
    // De a dos (uno por lector), alternando las anclas, hasta el limite de
    // tiempo; la primera tanda se lee siempre.
    const recortes = UMBRALES_NOMBRES.flatMap((u) => anclas.map((a) => () => recorteNombres(grande, a.caja, a.f, u)));
    for (let i = 0; i < recortes.length; i += 2) {
      if (i > 0 && Date.now() > limite) break;
      const leidos = await Promise.all(
        recortes.slice(i, i + 2).map(async (hacer) => {
          const r = hacer();
          if (!r) return "";
          const { data } = await ocr.addJob("recognize", r);
          return data.text.split("\n").map(tramoDeNombre).reduce((a, b) => (b.length > a.length ? b : a), "");
        }),
      );
      for (const n of leidos) if (n) agregar({ ...base, nombres: nombrePropio(n) });
    }
  }
  const datos = votarLecturas(lecturas);
  return { datos: datos?.documento ? datos : null, otroCodigo: !!codigo && !datos };
}
