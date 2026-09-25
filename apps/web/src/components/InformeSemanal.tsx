import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { toPng } from "html-to-image";
import type { Caja, Usuario } from "@bitacora/core";
import {
  agruparPorSemana,
  cajasEnProceso,
  claveLunes,
  formatoCorto,
  hoyStr,
  parrafoSemana,
  rangoLargo,
  resumenSemana,
  semanasConTrabajo,
  sumarDias,
} from "@bitacora/core";
import "../styles/reporte.css";

interface Props {
  usuario: Usuario;
  cajas: Caja[];
}

const ANCHO_HOJA = 900;

// El director no entra a la app: lo que recibe es esta hoja convertida en
// PNG, asi que la armo como si fuera a imprimirse -ancho fijo, todo visible
// sin scroll, con el logo de la UNAD arriba para que se vea institucional.
export function InformeSemanal({ usuario, cajas }: Props) {
  const hoy = hoyStr();
  const lunesActual = claveLunes(hoy);
  const semanas = semanasConTrabajo(cajas, hoy);
  const [elegido, setElegido] = useState<string | null>(null);
  const hojaRef = useRef<HTMLDivElement>(null);
  const [descargando, setDescargando] = useState(false);
  const [error, setError] = useState("");

  // Por defecto, la semana con trabajo mas reciente. Si la que estaba
  // elegida deja de tener trabajo (p. ej. borre una caja), vuelvo a esa.
  const lunes = elegido && semanas.includes(elegido) ? elegido : semanas[0];
  const indice = lunes ? semanas.indexOf(lunes) : -1;

  const marcoRef = useRef<HTMLDivElement>(null);
  const escala = useEscalaHoja(marcoRef, Boolean(lunes));
  const logo = useImagenIncrustada("/logo-unad.png");
  const firma = useImagenIncrustada("/firma.png");

  if (!lunes) {
    return (
      <div className="card vacio">
        Aún no hay semanas con trabajo registrado. El informe aparece apenas inicies tu primera caja.
      </div>
    );
  }

  const terminadas = [...(agruparPorSemana(cajas).get(lunes) ?? [])].sort((a, b) =>
    (a.fechaFin ?? "").localeCompare(b.fechaFin ?? "") || Number(a.numero) - Number(b.numero),
  );
  const resumen = resumenSemana(lunes, terminadas);
  const enProceso = cajasEnProceso(lunes, cajas);
  const esSemanaActual = lunes === lunesActual;
  const parrafo = parrafoSemana(resumen, enProceso, esSemanaActual);

  async function descargarPng() {
    if (!hojaRef.current) return;
    setDescargando(true);
    setError("");
    try {
      // Espero a que las fuentes esten listas para que el PNG no salga con
      // la tipografia de reserva del sistema en vez de la que diseñe.
      await document.fonts.ready;
      const hoja = hojaRef.current;
      await Promise.all([...hoja.querySelectorAll("img")].map((img) => img.decode().catch(() => {})));
      const opciones = { pixelRatio: 2, backgroundColor: "#ffffff" };
      // Safari (y todo navegador en iPhone) no alcanza a pintar las imagenes
      // en la primera captura y el logo salia en blanco. Una captura de
      // calentamiento que se descarta lo resuelve; en Chrome no hace falta.
      if (esWebKit()) await toPng(hoja, opciones);
      const dataUrl = await toPng(hoja, opciones);
      const enlace = document.createElement("a");
      enlace.download = `informe-semanal-${nombreArchivo(usuario.nombre)}-${resumen.lunes}.png`;
      enlace.href = dataUrl;
      enlace.click();
    } catch {
      setError("No se pudo generar la imagen. Intenta de nuevo.");
    } finally {
      setDescargando(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="informe-barra">
        <div className="field">
          <label htmlFor="semana">Semana</label>
          <select id="semana" value={lunes} onChange={(e) => setElegido(e.target.value)}>
            {semanas.map((s) => (
              <option key={s} value={s}>
                {formatoCorto(s)} – {formatoCorto(sumarDias(s, 5))}
                {s === lunesActual ? " (en curso)" : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="navegacion" style={{ alignSelf: "flex-end" }}>
          <button
            className="btn-secondary"
            disabled={indice >= semanas.length - 1}
            onClick={() => setElegido(semanas[indice + 1])}
            aria-label="Semana anterior con trabajo"
          >
            ← Anterior
          </button>
          <button
            className="btn-secondary"
            disabled={indice <= 0}
            onClick={() => setElegido(semanas[indice - 1])}
            aria-label="Semana siguiente con trabajo"
          >
            Siguiente →
          </button>
        </div>
        <button className="btn-primary" style={{ alignSelf: "flex-end" }} onClick={descargarPng} disabled={descargando}>
          {descargando ? "Generando…" : "Descargar imagen"}
        </button>
      </div>
      {error && <div className="error-msg">{error}</div>}

      <div className="informe-marco" ref={marcoRef}>
        <div
          className="informe-escala"
          style={{ transform: `scale(${escala.factor})`, height: escala.alto, width: ANCHO_HOJA }}
        >
          <div className="reporte-hoja" ref={hojaRef}>
            <div className="reporte-encabezado">
              <img className="reporte-logo" src={logo} alt="UNAD" />
              <div className="reporte-titulo">
                <div className="etiqueta">Informe semanal de archivo</div>
                <h1>Bitácora de Cajas</h1>
                <div className="rango">
                  Semana del {rangoLargo(resumen.lunes, resumen.sabado)}
                  {esSemanaActual && " · en curso"}
                </div>
              </div>
            </div>

            <div className="reporte-monitor">
              <div className="campo">
                <span className="k">Monitor</span>
                <span className="v">{usuario.nombre}</span>
              </div>
              <div className="campo">
                <span className="k">Rol</span>
                <span className="v">{usuario.rol}</span>
              </div>
            </div>

            <div className="reporte-seccion">
              <h2>Resumen de actividades</h2>
              <p className="reporte-parrafo">{parrafo}</p>
            </div>

            <div className="reporte-seccion">
              <h2>Detalle de cajas</h2>
              {terminadas.length > 0 || enProceso.length > 0 ? (
                <table className="reporte-tabla">
                  <thead>
                    <tr>
                      <th>Caja</th>
                      <th className="der">Carpetas</th>
                      <th>Inicio</th>
                      <th>Fin</th>
                      <th className="der">Año doc.</th>
                      <th>Clasificación</th>
                    </tr>
                  </thead>
                  <tbody>
                    {terminadas.map((caja) => (
                      <tr key={caja.numero}>
                        <td>{caja.numero}</td>
                        <td className="der">{caja.carpetas}</td>
                        <td>{formatoCorto(caja.fechaInicio)}</td>
                        <td>{caja.fechaFin ? formatoCorto(caja.fechaFin) : "—"}</td>
                        <td className="der">{caja.anioDocumentos ?? "—"}</td>
                        <td className="texto">{textoClasificacion(caja.clasificacion)}</td>
                      </tr>
                    ))}
                    {enProceso.map((caja) => (
                      <tr key={caja.numero} className="en-proceso">
                        <td>{caja.numero}</td>
                        <td className="der">{caja.carpetas}</td>
                        <td>{formatoCorto(caja.fechaInicio)}</td>
                        <td className="texto">En proceso</td>
                        <td className="der">{caja.anioDocumentos ?? "—"}</td>
                        <td className="texto">{textoClasificacion(caja.clasificacion)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="reporte-vacio">Sin cajas registradas en esta semana.</div>
              )}
            </div>

            <div className="reporte-totales">
              <div className="t principal">
                <span className="k">Carpetas culminadas</span>
                <span className="v">{resumen.totalCarpetas}</span>
              </div>
              <div className="t">
                <span className="k">Cajas culminadas</span>
                <span className="v">{resumen.totalCajas}</span>
              </div>
              <div className="t">
                <span className="k">En proceso</span>
                <span className="v chico">
                  {enProceso.length
                    ? enProceso.map((c) => `Caja ${c.numero} · ${c.carpetas} carp.`).join(", ")
                    : "Ninguna"}
                </span>
              </div>
            </div>

            <div className="reporte-firma">
              <div className="bloque">
                <img src={firma} alt="" />
                <div className="linea">{usuario.nombre}</div>
                <div className="cargo">{usuario.rol}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Paso el logo y la firma a data URL antes de mostrarlos: asi la imagen ya
// va dentro de la hoja cuando se captura, en vez de que la libreria tenga
// que volver a pedirla (que es justo lo que falla en Safari).
function useImagenIncrustada(ruta: string) {
  const [src, setSrc] = useState(ruta);
  useEffect(() => {
    let vigente = true;
    fetch(ruta)
      .then((r) => r.blob())
      .then(
        (blob) =>
          new Promise<string>((resolver, rechazar) => {
            const lector = new FileReader();
            lector.onload = () => resolver(lector.result as string);
            lector.onerror = rechazar;
            lector.readAsDataURL(blob);
          }),
      )
      .then((dataUrl) => { if (vigente) setSrc(dataUrl); })
      .catch(() => {});
    return () => { vigente = false; };
  }, [ruta]);
  return src;
}

function esWebKit() {
  const ua = navigator.userAgent;
  return (/AppleWebKit/.test(ua) && !/Chrome|Chromium|Edg/.test(ua)) || /iPhone|iPad/.test(ua);
}

function textoClasificacion(c: string | null) {
  if (!c) return "—";
  return c === "ACTIVA" ? "Activa" : "Inactiva";
}

function nombreArchivo(nombre: string) {
  return nombre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

// La hoja mide siempre 900px (asi sale la imagen), pero en pantalla la
// encojo para que quepa en el celular sin deslizar de lado. La escala es
// solo visual: la descarga toma la hoja a su tamaño real.
function useEscalaHoja(marcoRef: React.RefObject<HTMLDivElement>, hayHoja: boolean) {
  const [escala, setEscala] = useState({ factor: 1, alto: "auto" as number | "auto" });

  useLayoutEffect(() => {
    const marco = marcoRef.current;
    if (!marco) return;
    const hoja = marco.querySelector<HTMLElement>(".reporte-hoja");
    const medir = () => {
      const estilo = getComputedStyle(marco);
      const disponible = marco.clientWidth - parseFloat(estilo.paddingLeft) - parseFloat(estilo.paddingRight);
      const factor = Math.min(1, disponible / ANCHO_HOJA);
      const alto = hoja ? Math.ceil(hoja.offsetHeight * factor) : "auto";
      setEscala((previa) => (previa.factor === factor && previa.alto === alto ? previa : { factor, alto }));
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(marco);
    if (hoja) observador.observe(hoja);
    return () => observador.disconnect();
  }, [marcoRef, hayHoja]);

  return escala;
}
