import { useEffect, useRef, useState } from "react";
import { leerCodigoCedula, type DatosCedula } from "@bitacora/core";

type Lector = (imagen: Blob | ImageData) => Promise<{ bytes: Uint8Array }[]>;

// El lector de codigos (WebAssembly) pesa: se descarga la primera vez que
// se abre el escaner y queda listo para los siguientes.
let lector: Promise<Lector> | null = null;
function cargarLector(): Promise<Lector> {
  lector ??= Promise.all([import("zxing-wasm/reader"), import("zxing-wasm/reader/zxing_reader.wasm?url")]).then(
    ([zxing, { default: wasm }]) => {
      zxing.prepareZXingModule({ overrides: { locateFile: (ruta: string, prefijo: string) => (ruta.endsWith(".wasm") ? wasm : prefijo + ruta) } });
      return (imagen) => zxing.readBarcodes(imagen, { formats: ["PDF417"], tryHarder: true, maxNumberOfSymbols: 1 });
    },
  );
  lector.catch(() => (lector = null));
  return lector;
}

// Lo que tiene la camara para tomar una foto a resolucion completa (Chrome
// y Edge; Safari no la trae).
interface CapturaFoto {
  takePhoto(): Promise<Blob>;
}
type ConstructorCaptura = new (pista: MediaStreamTrack) => CapturaFoto;

const TIEMPO_ANALISIS = 5000;
const NO_ES_CEDULA = "Ese código no es el de una cédula amarilla o una tarjeta de identidad.";
// En el celular (pantalla tactil) no hay Espacio: se toma con el boton
// redondo, como en la app de la camara.
const TACTIL = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
const ACCION = TACTIL ? "toca el botón redondo" : "oprime Espacio";
const LISTO = `Pon el reverso dentro del recuadro y ${ACCION} para tomar la foto.`;

const esperar = (ms: number) => new Promise<null>((r) => setTimeout(() => r(null), ms));

interface Props {
  onLeido: (datos: DatosCedula) => void;
  onCerrar: () => void;
}

// Escaneo el codigo de barras del reverso de la cedula (o de su fotocopia en
// la carpeta): con Espacio tomo la foto, que no se guarda, y la analizo
// hasta 5 segundos. Si la camara no esta o no da permiso, queda tomar o
// subir una foto del reverso.
export function EscanerCedula({ onLeido, onCerrar }: Props) {
  const dialogoRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const flujoRef = useRef<MediaStream | null>(null);
  const vivoRef = useRef(true);
  const [estado, setEstado] = useState("Abriendo la cámara…");
  const [sinCamara, setSinCamara] = useState(false);
  const [lista, setLista] = useState(false);
  const [analizando, setAnalizando] = useState(false);
  const analizandoRef = useRef(false);

  useEffect(() => {
    dialogoRef.current?.showModal();
  }, []);

  // Prendo la camara y dejo el lector cargado para que la foto se analice
  // apenas se tome.
  useEffect(() => {
    vivoRef.current = true;
    let flujo: MediaStream | null = null;

    async function arrancar() {
      const lectorListo = cargarLector();
      if (!navigator.mediaDevices?.getUserMedia) {
        setSinCamara(true);
        setEstado("Este navegador no deja usar la cámara. Toma o sube una foto del reverso.");
        return;
      }
      try {
        flujo = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
      } catch (err) {
        if (!vivoRef.current) return;
        setSinCamara(true);
        const permiso = err instanceof DOMException && (err.name === "NotAllowedError" || err.name === "SecurityError");
        setEstado(permiso ? "El navegador no dio permiso para usar la cámara. Toma o sube una foto del reverso." : "No se encontró una cámara. Toma o sube una foto del reverso.");
        return;
      }
      if (!vivoRef.current) return flujo.getTracks().forEach((t) => t.stop());
      flujoRef.current = flujo;
      const video = videoRef.current!;
      video.srcObject = flujo;
      await video.play().catch(() => {});
      setEstado("Cargando el lector…");
      try {
        await lectorListo;
      } catch {
        if (vivoRef.current) setEstado("No se pudo cargar el lector. Revisa tu conexión y vuelve a abrir el escáner.");
        return;
      }
      if (!vivoRef.current) return;
      setLista(true);
      setEstado(LISTO);
    }

    arrancar();
    return () => {
      vivoRef.current = false;
      flujo?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // Primero pruebo una foto a resolucion completa (mas nitida que el video,
  // y el PDF417 es muy denso); si no sale, sigo con cuadros del video hasta
  // completar los 5 segundos, por si la primera salio movida.
  async function tomarFoto() {
    const video = videoRef.current;
    if (!lista || !video || analizandoRef.current) return;
    analizandoRef.current = true;
    setAnalizando(true);
    setEstado("Analizando la foto…");
    const limite = Date.now() + TIEMPO_ANALISIS;
    const leer = await cargarLector();
    let noEsCedula = false;
    const probar = async (imagen: Blob | ImageData) => {
      const [codigo] = await leer(imagen).catch(() => []);
      if (!codigo) return null;
      const datos = leerCodigoCedula(codigo.bytes);
      if (!datos) noEsCedula = true;
      return datos;
    };

    let datos: DatosCedula | null = null;
    const pista = flujoRef.current?.getVideoTracks()[0];
    const Captura = (window as unknown as { ImageCapture?: ConstructorCaptura }).ImageCapture;
    if (pista && Captura) {
      const foto = await Promise.race([new Captura(pista).takePhoto().catch(() => null), esperar(2500)]);
      if (foto) datos = await probar(foto);
    }
    const lienzo = document.createElement("canvas");
    const ctx = lienzo.getContext("2d", { willReadFrequently: true });
    while (!datos && ctx && vivoRef.current && Date.now() < limite) {
      if (!video.videoWidth) {
        await esperar(100);
        continue;
      }
      lienzo.width = video.videoWidth;
      lienzo.height = video.videoHeight;
      ctx.drawImage(video, 0, 0);
      datos = await probar(ctx.getImageData(0, 0, lienzo.width, lienzo.height));
    }

    analizandoRef.current = false;
    if (!vivoRef.current) return;
    setAnalizando(false);
    if (datos) return onLeido(datos);
    setEstado(
      noEsCedula
        ? NO_ES_CEDULA
        : `No se pudo leer el código. Acércalo hasta que llene el recuadro, que se vea nítido y sin reflejos, y ${ACCION} otra vez.`,
    );
  }

  async function leerFoto(archivo: File | undefined) {
    if (!archivo || analizandoRef.current) return;
    analizandoRef.current = true;
    setAnalizando(true);
    setEstado("Leyendo la foto…");
    try {
      const [codigo] = await (await cargarLector())(archivo);
      const datos = codigo && leerCodigoCedula(codigo.bytes);
      if (datos) return onLeido(datos);
      setEstado(codigo ? NO_ES_CEDULA : "No se encontró el código en la foto. Tómala de cerca, derecha y con buena luz.");
    } catch {
      setEstado("No se pudo leer la foto. Revisa tu conexión e inténtalo de nuevo.");
    } finally {
      analizandoRef.current = false;
      if (vivoRef.current) setAnalizando(false);
    }
  }

  // Espacio toma la foto, este donde este el foco. Escucho antes que el
  // formulario de Expedientes para que no arranque el dictado. Sobre un
  // boton dejo que lo presione (el de "Tomar foto" hace lo mismo).
  const tomarFotoRef = useRef(tomarFoto);
  tomarFotoRef.current = tomarFoto;
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key !== " " || e.ctrlKey || e.metaKey || e.altKey) return;
      e.stopPropagation();
      if ((e.target as HTMLElement).closest?.("button")) return;
      e.preventDefault();
      if (!e.repeat) tomarFotoRef.current();
    };
    window.addEventListener("keydown", alTeclear, true);
    return () => window.removeEventListener("keydown", alTeclear, true);
  }, []);

  return (
    <dialog
      ref={dialogoRef}
      className="modal escaner"
      onClose={onCerrar}
      onClick={(e) => { if (e.target === dialogoRef.current) onCerrar(); }}
      aria-labelledby="titulo-escaner"
    >
      <div className="modal-cuerpo">
        <div>
          <h2 id="titulo-escaner">Escanear cédula</h2>
          <p className="hint">
            El código de barras del reverso de la cédula amarilla o de la tarjeta de identidad. La cédula digital no
            se puede escanear: su código está cifrado.
          </p>
        </div>
        {!sinCamara && (
          <div className={`escaner-visor${analizando ? " analizando" : ""}`}>
            <video ref={videoRef} muted playsInline aria-label="Vista de la cámara" />
            <span className="escaner-guia" aria-hidden />
          </div>
        )}
        {!sinCamara && TACTIL && (
          <button
            type="button"
            className="obturador"
            onClick={tomarFoto}
            aria-disabled={!lista || analizando}
            aria-label={analizando ? "Analizando la foto" : "Tomar foto"}
          >
            <span aria-hidden />
          </button>
        )}
        <p className="escaner-estado" role="status">{estado}</p>
      </div>
      <div className="modal-pie">
        <label className={`btn-secondary${analizando ? " deshabilitado" : ""}`}>
          Subir foto
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            disabled={analizando}
            onChange={(e) => { leerFoto(e.target.files?.[0]); e.target.value = ""; }}
          />
        </label>
        <div className="derecha">
          <button type="button" className="btn-secondary" onClick={onCerrar}>Cancelar</button>
          {!sinCamara && !TACTIL && (
            <button type="button" className="btn-primary" onClick={tomarFoto} aria-disabled={!lista || analizando}>
              {analizando ? "Analizando…" : <>Tomar foto <kbd>Espacio</kbd></>}
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
