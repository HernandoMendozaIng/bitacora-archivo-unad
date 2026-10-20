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

interface Props {
  onLeido: (datos: DatosCedula) => void;
  onCerrar: () => void;
}

// Escaneo el codigo de barras del reverso de la cedula (o de su fotocopia en
// la carpeta) con la camara. Si la camara no esta o no da permiso, queda
// tomar o subir una foto del reverso.
export function EscanerCedula({ onLeido, onCerrar }: Props) {
  const dialogoRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [estado, setEstado] = useState("Abriendo la cámara…");
  const [sinCamara, setSinCamara] = useState(false);
  const [leyendoFoto, setLeyendoFoto] = useState(false);
  const onLeidoRef = useRef(onLeido);
  onLeidoRef.current = onLeido;

  useEffect(() => {
    dialogoRef.current?.showModal();
  }, []);

  // Cada cuarto de segundo paso un cuadro del video al lector hasta que
  // encuentre una cedula.
  useEffect(() => {
    let vivo = true;
    let flujo: MediaStream | null = null;
    let espera: ReturnType<typeof setTimeout>;
    const lienzo = document.createElement("canvas");
    const ctx = lienzo.getContext("2d", { willReadFrequently: true });

    async function arrancar() {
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
        if (!vivo) return;
        setSinCamara(true);
        const permiso = err instanceof DOMException && (err.name === "NotAllowedError" || err.name === "SecurityError");
        setEstado(permiso ? "El navegador no dio permiso para usar la cámara. Toma o sube una foto del reverso." : "No se encontró una cámara. Toma o sube una foto del reverso.");
        return;
      }
      if (!vivo) return flujo.getTracks().forEach((t) => t.stop());
      const video = videoRef.current!;
      video.srcObject = flujo;
      await video.play().catch(() => {});
      setEstado("Cargando el lector…");
      let leer: Lector;
      try {
        leer = await cargarLector();
      } catch {
        if (vivo) setEstado("No se pudo cargar el lector. Revisa tu conexión y vuelve a abrir el escáner.");
        return;
      }
      if (vivo) setEstado("Acerca el código de barras del reverso hasta que llene el recuadro.");
      const buscar = async () => {
        if (!vivo || !ctx) return;
        if (video.videoWidth) {
          lienzo.width = video.videoWidth;
          lienzo.height = video.videoHeight;
          ctx.drawImage(video, 0, 0);
          try {
            const [codigo] = await leer(ctx.getImageData(0, 0, lienzo.width, lienzo.height));
            if (!vivo) return;
            if (codigo) {
              const datos = leerCodigoCedula(codigo.bytes);
              if (datos) return onLeidoRef.current(datos);
              setEstado("Ese código no es el de una cédula amarilla o una tarjeta de identidad.");
            }
          } catch {
            // Un cuadro que no se pudo procesar: sigo con el proximo.
          }
        }
        espera = setTimeout(buscar, 250);
      };
      buscar();
    }

    arrancar();
    return () => {
      vivo = false;
      clearTimeout(espera);
      flujo?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function leerFoto(archivo: File | undefined) {
    if (!archivo) return;
    setLeyendoFoto(true);
    setEstado("Leyendo la foto…");
    try {
      const [codigo] = await (await cargarLector())(archivo);
      const datos = codigo && leerCodigoCedula(codigo.bytes);
      if (datos) return onLeido(datos);
      setEstado(
        codigo
          ? "Ese código no es el de una cédula amarilla o una tarjeta de identidad."
          : "No se encontró el código en la foto. Tómala de cerca, derecha y con buena luz.",
      );
    } catch {
      setEstado("No se pudo leer la foto. Revisa tu conexión e inténtalo de nuevo.");
    } finally {
      setLeyendoFoto(false);
    }
  }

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
          <div className="escaner-visor">
            <video ref={videoRef} muted playsInline aria-label="Vista de la cámara" />
            <span className="escaner-guia" aria-hidden />
          </div>
        )}
        <p className="escaner-estado" role="status">{estado}</p>
      </div>
      <div className="modal-pie">
        <label className={`btn-secondary${leyendoFoto ? " deshabilitado" : ""}`}>
          {leyendoFoto ? "Leyendo…" : "Tomar o subir foto"}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            disabled={leyendoFoto}
            onChange={(e) => { leerFoto(e.target.files?.[0]); e.target.value = ""; }}
          />
        </label>
        <div className="derecha">
          <button type="button" className="btn-secondary" onClick={onCerrar}>Cancelar</button>
        </div>
      </div>
    </dialog>
  );
}
