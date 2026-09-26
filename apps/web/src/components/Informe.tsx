import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { toJpeg, toPng } from "html-to-image";
import type { Caja, MetasPorAnio, TipoPeriodo, Usuario } from "@bitacora/core";
import {
  agruparPorPeriodo,
  avancePorAnio,
  cajasEnProceso,
  cierrePeriodo,
  descripcionPeriodo,
  finPeriodo,
  formatoCorto,
  hoyStr,
  inicioPeriodo,
  mesLargo,
  nombrePeriodo,
  parrafoPeriodo,
  periodosConTrabajo,
  resumenPeriodo,
} from "@bitacora/core";
import "../styles/reporte.css";

interface Props {
  usuario: Usuario;
  cajas: Caja[];
  metas: MetasPorAnio;
}

const ANCHO_HOJA = 900;

type Formato = "png" | "pdf";

const TIPOS: { id: TipoPeriodo; texto: string }[] = [
  { id: "semanal", texto: "Semanal" },
  { id: "quincenal", texto: "Quincenal" },
  { id: "mensual", texto: "Mensual" },
];

// El director no entra a la app: lo que recibe es esta hoja convertida en
// PNG, asi que la armo como si fuera a imprimirse -ancho fijo, todo visible
// sin scroll, con el logo de la UNAD arriba para que se vea institucional.
// Lo normal es el semanal, pero la misma hoja sale por quincena o por mes
// cuando me piden el consolidado.
export function Informe({ usuario, cajas, metas }: Props) {
  const hoy = hoyStr();
  const [tipo, setTipo] = useState<TipoPeriodo>("semanal");
  const actual = inicioPeriodo(tipo, hoy);
  const periodos = periodosConTrabajo(tipo, cajas, hoy);
  const [elegido, setElegido] = useState<string | null>(null);
  const hojaRef = useRef<HTMLDivElement>(null);
  const [descargando, setDescargando] = useState<Formato | null>(null);
  const [error, setError] = useState("");

  // Por defecto, el periodo con trabajo mas reciente. Si el que estaba
  // elegido deja de tener trabajo (p. ej. borre una caja) o cambio de
  // semanal a mensual, vuelvo a ese.
  const desde = elegido && periodos.includes(elegido) ? elegido : periodos[0];
  const indice = desde ? periodos.indexOf(desde) : -1;

  const marcoRef = useRef<HTMLDivElement>(null);
  const escala = useEscalaHoja(marcoRef, Boolean(desde));
  const logo = useImagenIncrustada("/logo-unad.png");
  const firma = useImagenIncrustada("/firma.png");

  if (!desde) {
    return (
      <div className="card vacio">
        Aún no hay trabajo registrado. El informe aparece apenas inicies tu primera caja.
      </div>
    );
  }

  const terminadas = [...(agruparPorPeriodo(tipo, cajas).get(desde) ?? [])].sort((a, b) =>
    (a.fechaFin ?? "").localeCompare(b.fechaFin ?? "") || Number(a.numero) - Number(b.numero),
  );
  const resumen = resumenPeriodo(tipo, desde, terminadas);
  const enProceso = cajasEnProceso(tipo, desde, cajas);
  const esPeriodoActual = desde === actual;
  const nombre = nombrePeriodo(tipo);

  // El avance solo de las vigencias que se tocaron en este periodo, y con
  // lo que estaba culminado a su cierre -no con lo de hoy.
  const aniosDelPeriodo = [
    ...new Set([...terminadas, ...enProceso].map((c) => c.anioDocumentos).filter((a): a is number => a !== null)),
  ].sort((a, b) => a - b);
  const avance = avancePorAnio(cajas, metas, aniosDelPeriodo, cierrePeriodo(tipo, desde));
  const parrafo = parrafoPeriodo(resumen, enProceso, esPeriodoActual, avance);

  // La misma captura sirve para los dos formatos: el PNG es lo que mando
  // por chat, y el PDF es esa imagen puesta en una hoja carta para
  // imprimirla o adjuntarla a un correo.
  async function descargar(formato: Formato) {
    if (!hojaRef.current) return;
    setDescargando(formato);
    setError("");
    try {
      const dataUrl = await capturarHoja(hojaRef.current, formato);
      const base = `informe-${tipo}-${nombreArchivo(usuario.nombre)}-${resumen.desde}`;
      if (formato === "png") {
        guardarArchivo(dataUrl, `${base}.png`);
      } else {
        const pdf = await armarPdf(dataUrl);
        guardarArchivo(URL.createObjectURL(pdf), `${base}.pdf`);
      }
    } catch {
      setError(`No se pudo generar ${formato === "png" ? "la imagen" : "el PDF"}. Intenta de nuevo.`);
    } finally {
      setDescargando(null);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="tabs tipo-informe" role="radiogroup" aria-label="Tipo de informe">
        {TIPOS.map((t) => (
          <button
            key={t.id}
            role="radio"
            className="tab"
            aria-checked={tipo === t.id}
            onClick={() => { setTipo(t.id); setElegido(null); }}
          >
            {t.texto}
          </button>
        ))}
      </div>
      <div className="informe-barra">
        <div className="field">
          <label htmlFor="periodo">{mayuscula(nombre)}</label>
          <select id="periodo" value={desde} onChange={(e) => setElegido(e.target.value)}>
            {periodos.map((p) => (
              <option key={p} value={p}>
                {etiquetaPeriodo(tipo, p)}
                {p === actual ? " (en curso)" : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="navegacion" style={{ alignSelf: "flex-end" }}>
          <button
            className="btn-secondary"
            disabled={indice >= periodos.length - 1}
            onClick={() => setElegido(periodos[indice + 1])}
            aria-label={`${mayuscula(nombre)} anterior con trabajo`}
          >
            ← Anterior
          </button>
          <button
            className="btn-secondary"
            disabled={indice <= 0}
            onClick={() => setElegido(periodos[indice - 1])}
            aria-label={`${mayuscula(nombre)} siguiente con trabajo`}
          >
            Siguiente →
          </button>
        </div>
        <div className="descargas">
          <button className="btn-primary" onClick={() => descargar("png")} disabled={descargando !== null}>
            {descargando === "png" ? "Generando…" : "Descargar imagen"}
          </button>
          <button className="btn-secondary" onClick={() => descargar("pdf")} disabled={descargando !== null}>
            {descargando === "pdf" ? "Generando…" : "Descargar PDF"}
          </button>
        </div>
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
                <div className="etiqueta">Informe {tipo} de archivo</div>
                <h1>Bitácora de Cajas</h1>
                <div className="rango">
                  {mayuscula(descripcionPeriodo(tipo, desde, false))}
                  {esPeriodoActual && " · en curso"}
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
                <div className="reporte-vacio">Sin cajas registradas en {tipo === "mensual" ? "este mes" : `esta ${nombre}`}.</div>
              )}
            </div>

            {avance.length > 0 && (
              <div className="reporte-seccion">
                <h2>Avance por vigencia</h2>
                <table className="reporte-tabla">
                  <thead>
                    <tr>
                      <th>Vigencia</th>
                      <th className="der">Cajas asignadas</th>
                      <th className="der">Culminadas en {tipo === "mensual" ? "el" : "la"} {nombre}</th>
                      <th className="der">Culminadas a la fecha</th>
                      <th>Avance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {avance.map((a) => (
                      <tr key={a.anio}>
                        <td>{a.anio}</td>
                        <td className="der">{a.asignadas ?? "—"}</td>
                        <td className="der">{terminadas.filter((c) => c.anioDocumentos === a.anio).length}</td>
                        <td className="der">{a.culminadas}</td>
                        {a.porcentaje !== null ? (
                          <td>
                            <span className="barra-mini">
                              <span style={{ width: `${Math.min(100, a.porcentaje)}%` }} />
                            </span>
                            {a.porcentaje} %
                          </td>
                        ) : (
                          <td className="sin-meta">Total asignado sin definir</td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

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

// Para el PDF capturo en JPEG: con PNG el archivo pasaba de 13 MB, que no
// sale por correo, y a esta resolucion la letra se ve igual de nitida.
async function capturarHoja(hoja: HTMLElement, formato: Formato) {
  // Espero a que las fuentes esten listas para que la captura no salga con
  // la tipografia de reserva del sistema en vez de la que diseñe.
  await document.fonts.ready;
  await Promise.all([...hoja.querySelectorAll("img")].map((img) => img.decode().catch(() => {})));
  const opciones = { pixelRatio: 2, backgroundColor: "#ffffff" };
  // Safari (y todo navegador en iPhone) no alcanza a pintar las imagenes
  // en la primera captura y el logo salia en blanco. Una captura de
  // calentamiento que se descarta lo resuelve; en Chrome no hace falta.
  const capturar = formato === "png" ? toPng : (h: HTMLElement) => toJpeg(h, { ...opciones, quality: 0.92 });
  if (esWebKit()) await capturar(hoja, opciones);
  return capturar(hoja, opciones);
}

// Hoja carta con 12 mm de margen. La imagen ocupa todo el ancho y, si un
// informe largo (un mes con muchas cajas) no cabe de alto, la achico para
// que quede en una sola pagina en vez de cortar la tabla a la mitad.
// jsPDF pesa bastante, asi que solo se descarga cuando alguien pide un PDF.
async function armarPdf(dataUrl: string): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "letter", orientation: "portrait" });
  const margen = 12;
  const anchoUtil = pdf.internal.pageSize.getWidth() - margen * 2;
  const altoUtil = pdf.internal.pageSize.getHeight() - margen * 2;
  const { width, height } = pdf.getImageProperties(dataUrl);
  const escala = Math.min(anchoUtil / width, altoUtil / height);
  const ancho = width * escala;
  const alto = height * escala;
  pdf.addImage(dataUrl, "JPEG", margen + (anchoUtil - ancho) / 2, margen, ancho, alto);
  return pdf.output("blob");
}

function guardarArchivo(href: string, nombre: string) {
  const enlace = document.createElement("a");
  enlace.download = nombre;
  enlace.href = href;
  enlace.click();
  if (href.startsWith("blob:")) setTimeout(() => URL.revokeObjectURL(href), 60_000);
}

function esWebKit() {
  const ua = navigator.userAgent;
  return (/AppleWebKit/.test(ua) && !/Chrome|Chromium|Edg/.test(ua)) || /iPhone|iPad/.test(ua);
}

function mayuscula(texto: string) {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

// Lo que se lee en el selector: corto para semanas y quincenas, el nombre
// del mes para el mensual.
function etiquetaPeriodo(tipo: TipoPeriodo, desde: string) {
  if (tipo === "mensual") return mayuscula(mesLargo(desde));
  return `${formatoCorto(desde)} – ${formatoCorto(finPeriodo(tipo, desde))}`;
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
