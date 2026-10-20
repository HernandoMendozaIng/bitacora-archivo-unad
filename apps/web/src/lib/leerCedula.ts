import { leerCodigoCedula, leerFrenteCedula, votarLecturas, type DatosCedula } from "@bitacora/core";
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
  if (umbral) {
    const datos = g.getImageData(0, 0, c.width, c.height);
    const p = datos.data;
    for (let i = 0; i < p.length; i += 4) {
      const v = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2] < umbral ? 0 : 255;
      p[i] = p[i + 1] = p[i + 2] = v;
    }
    g.putImageData(datos, 0, 0);
  }
  return c;
}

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
  const leerTexto = async (grados: number, maximo: number, umbral = 0) => {
    const { data } = await ocr.addJob("recognize", lienzo(fuente, ancho, alto, grados, maximo, umbral));
    const datos = leerFrenteCedula(data.text);
    if (datos) lecturas.push(datos);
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
  const datos = votarLecturas(lecturas);
  return { datos: datos?.documento ? datos : null, otroCodigo: !!codigo && !datos };
}
