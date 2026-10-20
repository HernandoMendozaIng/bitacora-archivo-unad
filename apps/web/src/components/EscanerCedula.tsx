import { useEffect, useRef, useState } from "react";
import type { DatosCedula } from "@bitacora/core";
import { leerCedula, prepararLectores, type Lectura } from "../lib/leerCedula";

// Lo que tiene la camara para tomar una foto a resolucion completa (Chrome
// y Edge; Safari no la trae).
interface CapturaFoto {
  takePhoto(): Promise<Blob>;
}
type ConstructorCaptura = new (pista: MediaStreamTrack) => CapturaFoto;

const TIEMPO_ANALISIS = 5000;
// En el celular (pantalla tactil) no hay Espacio: se toma con el boton
// redondo, como en la app de la camara.
const TACTIL = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
const ACCION = TACTIL ? "toca el botón redondo" : "oprime Espacio";
const LISTO = `Pon la cédula, o su fotocopia, dentro del recuadro y ${ACCION} para tomar la foto.`;
const SIN_CAMARA = "Toma o sube una foto de la cédula, por el frente o por el reverso.";

const esperar = (ms: number) => new Promise<null>((r) => setTimeout(() => r(null), ms));

interface Props {
  onLeido: (datos: DatosCedula) => void;
  onCerrar: () => void;
}

// Escaneo la cedula (o su fotocopia en la carpeta) por el frente o por el
// reverso: con Espacio, o el boton redondo en el celular, tomo la foto, que
// no se guarda, y la analizo hasta 5 segundos. Si la camara no esta o no da
// permiso, queda tomar o subir una foto.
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

  // Prendo la camara y dejo los lectores cargados para que la foto se
  // analice apenas se tome.
  useEffect(() => {
    vivoRef.current = true;
    let flujo: MediaStream | null = null;

    async function arrancar() {
      const lectoresListos = prepararLectores();
      lectoresListos.catch(() => {});
      if (!navigator.mediaDevices?.getUserMedia) {
        setSinCamara(true);
        setEstado(`Este navegador no deja usar la cámara. ${SIN_CAMARA}`);
        return;
      }
      try {
        flujo = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 3840 }, height: { ideal: 2160 } },
          audio: false,
        });
      } catch (err) {
        if (!vivoRef.current) return;
        setSinCamara(true);
        const permiso = err instanceof DOMException && (err.name === "NotAllowedError" || err.name === "SecurityError");
        setEstado(`${permiso ? "El navegador no dio permiso para usar la cámara." : "No se encontró una cámara."} ${SIN_CAMARA}`);
        return;
      }
      if (!vivoRef.current) return flujo.getTracks().forEach((t) => t.stop());
      flujoRef.current = flujo;
      const video = videoRef.current!;
      video.srcObject = flujo;
      await video.play().catch(() => {});
      setEstado("Cargando el lector (la primera vez tarda unos segundos)…");
      try {
        await lectoresListos;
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

  type Imagen = { fuente: CanvasImageSource; ancho: number; alto: number };

  async function analizar(obtener: () => Promise<Imagen | null>, ayuda: string) {
    if (analizandoRef.current) return;
    analizandoRef.current = true;
    setAnalizando(true);
    setEstado("Analizando la foto…");
    const limite = Date.now() + TIEMPO_ANALISIS;
    let lectura: Lectura = { datos: null, otroCodigo: false };
    try {
      const imagen = await obtener();
      if (imagen) lectura = await leerCedula(imagen.fuente, imagen.ancho, imagen.alto, limite);
    } catch {
      // Sin lectura: abajo se muestra la ayuda.
    }
    analizandoRef.current = false;
    if (!vivoRef.current) return;
    setAnalizando(false);
    if (lectura.datos) return onLeido(lectura.datos);
    setEstado(lectura.otroCodigo ? "Ese código no es el de una cédula amarilla o una tarjeta de identidad." : ayuda);
  }

  // La foto a resolucion completa si la camara la da (mas nitida); si no, el
  // cuadro del video en ese instante.
  function tomarFoto() {
    const video = videoRef.current;
    if (!lista || !video) return;
    analizar(async () => {
      const pista = flujoRef.current?.getVideoTracks()[0];
      const Captura = (window as unknown as { ImageCapture?: ConstructorCaptura }).ImageCapture;
      if (pista && Captura) {
        const foto = await Promise.race([new Captura(pista).takePhoto().catch(() => null), esperar(2000)]);
        if (foto) {
          const mapa = await createImageBitmap(foto);
          return { fuente: mapa, ancho: mapa.width, alto: mapa.height };
        }
      }
      if (!video.videoWidth) return null;
      const cuadro = document.createElement("canvas");
      cuadro.width = video.videoWidth;
      cuadro.height = video.videoHeight;
      cuadro.getContext("2d")!.drawImage(video, 0, 0);
      return { fuente: cuadro, ancho: cuadro.width, alto: cuadro.height };
    }, `No se pudo leer la cédula. Acércala hasta que llene el recuadro, que se vea nítida y sin reflejos, y ${ACCION} otra vez. También puedes subir una foto.`);
  }

  function leerFoto(archivo: File | undefined) {
    if (!archivo) return;
    analizar(async () => {
      const mapa = await createImageBitmap(archivo);
      return { fuente: mapa, ancho: mapa.width, alto: mapa.height };
    }, "No se pudo leer la cédula en la foto. Tómala de cerca, derecha y con buena luz.");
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
            Por el frente (número, apellidos y nombres impresos) o por el código de barras del reverso, también en la
            fotocopia de la carpeta.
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
