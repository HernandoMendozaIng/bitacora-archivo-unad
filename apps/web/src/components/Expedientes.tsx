// Pestaña Expedientes (solo Hernando): dictado por voz de los expedientes
// de cada caja, tabla por paginas, enlace con la base y exportacion.

import { useEffect, useRef, useState } from "react";
import type { Caja, DatosCedula, DocumentoExpediente, Expediente } from "@bitacora/core";
import {
  SECUENCIA,
  aCatalogo,
  nuevosParaCatalogo,
  aplicarNivel,
  nivelDe,
  cuadreCarpetas,
  textoCuadre,
  documentoPorPagina,
  faltantes,
  filasParaExportar,
  hastaDocumento,
  dictadoDeCedula,
  interpretarDictado,
  nombreGrupo,
  esClasificacion,
  ordenarDocumentos,
  ordenarPorDocumento,
  ordenarRecientes,
  paginar,
  posicionEnSecuencia,
  textoPaginas,
  tipoCorto,
} from "@bitacora/core";
import { borrarExpediente, escucharExpedientes, guardarExpediente, mensajeError } from "../lib/repo";
import { useDictado } from "../lib/useDictado";
import { EnlaceBase } from "./EnlaceBase";
import { EscanerCedula } from "./EscanerCedula";
import { agregarAlCatalogo, escucharCatalogo, leerBase } from "../lib/base";

interface Props {
  cedula: string;
  nombre: string;
  idPublico?: string;
  cajas: Caja[];
}

interface Borrador {
  id?: string;
  creadoEn?: string;
  documento: string;
  apellidos: string;
  nombres: string;
  documentos: DocumentoExpediente[];
}

const VACIO: Borrador = { documento: "", apellidos: "", nombres: "", documentos: hastaDocumento(SECUENCIA.length - 1) };

const CORTOS = ["Cédula", "Diploma", "Acta", "ICFES"];

function grupoDe(c: Caja) {
  return c.anioDocumentos !== null && esClasificacion(c.clasificacion)
    ? nombreGrupo({ anio: c.anioDocumentos, clasificacion: c.clasificacion })
    : "Sin año o clasificación";
}

// Primero mis cajas con cuantos expedientes lleva cada una; al abrir una
// dicto sus expedientes y veo su tabla por paginas. Todo queda en la app:
// de aqui los paso despues a la base de datos oficial.
export function Expedientes({ cedula, nombre, idPublico, cajas }: Props) {
  const ordenadas = ordenarRecientes(cajas);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [todos, setTodos] = useState<Expediente[]>([]);

  useEffect(() => escucharExpedientes(cedula, setTodos), [cedula]);
  // Tipos documentales de la base (hoja Listas): se sugieren al escribir un
  // adicional y el dictado los usa para nombrarlos igual que en la base.
  const [catalogo, setCatalogo] = useState<string[]>([]);
  useEffect(() => escucharCatalogo(setCatalogo), []);

  // Los expedientes que se dictaron cuando se decia solo "Diploma" y
  // "Acta" se actualizan una vez al nivel correcto (bachiller, o pregrado
  // si traen hoja de vida), y los que decian "Documento de identidad" pasan
  // a "Copia de la cedula de ciudadanía".
  const actualizados = useRef(new Set<string>());
  useEffect(() => {
    for (const e of todos) {
      if (!e.id || actualizados.current.has(e.id)) continue;
      const documentos = aplicarNivel(e.documentos);
      if (JSON.stringify(documentos) === JSON.stringify(e.documentos)) continue;
      actualizados.current.add(e.id);
      guardarExpediente(cedula, { ...e, documentos }).catch(() => actualizados.current.delete(e.id!));
    }
  }, [todos, cedula]);

  const caja = ordenadas.find((c) => c.id === abierta);
  if (caja) {
    return (
      <CajaExpedientes
        catalogo={catalogo}
        cedula={cedula}
        nombre={nombre}
        idPublico={idPublico}
        caja={caja}
        expedientes={ordenarPorDocumento(todos.filter((e) => e.cajaId === caja.id))}
        onVolver={() => setAbierta(null)}
      />
    );
  }

  return (
    <div className="expedientes">
    <ExportarMios nombre={nombre} cajas={ordenadas} dictados={todos} catalogo={catalogo} />
    <section className="card tabla-card">
      <div className="card-head">
        <h2>Expedientes por caja</h2>
        <span className="hint">Abre una caja para dictar sus expedientes y ver su tabla.</span>
      </div>
      {!ordenadas.length ? (
        <div className="vacio">Registra primero una caja para dictar sus expedientes.</div>
      ) : (
        <table className="tabla-historial">
          <thead>
            <tr>
              <th>Caja</th>
              <th>Vigencia</th>
              <th className="right">Expedientes / carpetas</th>
              <th><span className="sr-only">Abrir</span></th>
            </tr>
          </thead>
          <tbody>
            {ordenadas.map((c) => {
              const cuadre = cuadreCarpetas(c.carpetas, todos.filter((e) => e.cajaId === c.id).length);
              return (
                <tr key={c.id}>
                  <td data-label="Caja" className="caja-num num">{c.numero}</td>
                  <td data-label="Vigencia">
                    {grupoDe(c)}
                    {c.estado === "en_progreso" ? " · en curso" : ""}
                  </td>
                  <td data-label="Expedientes / carpetas" className="right num">
                    {cuadre.registrados} de {cuadre.carpetas}{" "}
                    <EstadoCuadre cuadre={cuadre} />
                  </td>
                  <td className="right acciones-celda">
                    <button className="btn-secondary btn-sm" onClick={() => setAbierta(c.id!)}>
                      Abrir caja
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
    </div>
  );
}

// Exporta en formato RegistroDoc lo que Hernando ha actualizado en la base
// de una vigencia (lo que modifico y lo que esta en sus cajas, con los
// documentos y folios que dicto), para subirlo a la base de datos oficial.
// Si ese archivo se vuelve a importar, no se duplica nada y queda la
// version mas reciente.
function ExportarMios({ nombre, cajas, dictados, catalogo }: { nombre: string; cajas: Caja[]; dictados: Expediente[]; catalogo: string[] }) {
  const vigencias = [...new Set(cajas.map((c) => c.anioDocumentos).filter((a): a is number => a !== null))].sort((a, b) => b - a);
  const [vigencia, setVigencia] = useState<number | null>(vigencias[0] ?? null);
  const [estado, setEstado] = useState("");
  if (!vigencias.length) return null;

  async function exportar() {
    if (vigencia === null) return;
    setEstado("Generando…");
    try {
      const mias = cajas.filter((c) => c.anioDocumentos === vigencia);
      const base = await leerBase(vigencia);
      const deCajas = filasParaExportar(mias, dictados, base, catalogo);
      const yaEstan = new Set(deCajas.map((e) => e.documento));
      const filas = [...deCajas, ...base.filter((e) => e.actualizadoPor === nombre && !yaEstan.has(e.documento))];
      if (!filas.length) return setEstado(`No hay expedientes actualizados por ti en ${vigencia}.`);
      const { exportarRegistroDoc, RELLENO_HERNANDO } = await import("../lib/exportarRegistroDoc");
      await exportarRegistroDoc(vigencia, filas, `registrodoc-${vigencia}-actualizados-${nombre.split(" ")[0].toLowerCase()}`, undefined, RELLENO_HERNANDO);
      setEstado(`Listo: ${filas.length} expedientes.`);
    } catch {
      setEstado("No se pudo generar el Excel. Revisa tu conexión.");
    }
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2>Exportar lo que actualicé</h2>
        <div className="acciones">
          <select className="selector-chico" aria-label="Vigencia" value={vigencia ?? ""} onChange={(e) => setVigencia(Number(e.target.value))}>
            {vigencias.map((v) => <option key={v} value={v}>Vigencia {v}</option>)}
          </select>
          <button className="btn-primary btn-sm" onClick={exportar} disabled={estado === "Generando…"}>
            {estado === "Generando…" ? "Generando…" : "Exportar a RegistroDoc"}
          </button>
        </div>
      </div>
      <span className="hint">
        Formato RegistroDoc con lo que modificaste y lo que está en tus cajas de esa vigencia, con los documentos y
        folios que dictaste. Si se sube a la base, no se
        duplica nada: queda la versión más reciente de cada expediente.
      </span>
      {estado && estado !== "Generando…" && <div className="hint" style={{ marginTop: 6 }}>{estado}</div>}
    </section>
  );
}

interface PropsCaja {
  catalogo: string[];
  cedula: string;
  nombre: string;
  idPublico?: string;
  caja: Caja;
  expedientes: Expediente[];
  onVolver: () => void;
}

// Mientras reviso la caja voy dictando cada expediente: documento,
// apellidos, nombres y hasta que documento tiene. La app lo reparte en los
// campos, yo corrijo lo que haya entendido mal y guardo.
function CajaExpedientes({ catalogo, cedula, nombre, idPublico, caja, expedientes, onVolver }: PropsCaja) {
  const [borrador, setBorrador] = useState<Borrador>(VACIO);
  const [dictado, setDictado] = useState("");
  const [nuevoAdicional, setNuevoAdicional] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [confirmarBorrado, setConfirmarBorrado] = useState<string | null>(null);
  // Documentos nuevos que ya conteste "solo en este expediente": no vuelvo a
  // preguntar por ellos mientras siga en la caja.
  const [noAgregar, setNoAgregar] = useState<string[]>([]);
  const [agregandoLista, setAgregandoLista] = useState(false);
  // Los nuevos de expedientes ya guardados sin contestar la pregunta: la
  // pregunta sigue visible aunque el formulario se limpie.
  const [pendientesLista, setPendientesLista] = useState<DocumentoExpediente[]>([]);
  const nuevos = catalogo.length
    ? nuevosParaCatalogo([...pendientesLista, ...borrador.documentos], catalogo).filter((n) => !noAgregar.includes(n.toLowerCase()))
    : [];

  async function sumarALista() {
    setAgregandoLista(true);
    try {
      await agregarAlCatalogo(nuevos);
      setPendientesLista([]);
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setAgregandoLista(false);
    }
  }

  // Cada vez que cambia lo dictado (por voz o escrito) vuelvo a llenar los
  // campos; lo que corrija a mano despues de dictar se respeta.
  const voz = useDictado((texto) => aplicarDictado(texto));
  function aplicarDictado(texto: string) {
    setDictado(texto);
    const d = interpretarDictado(texto, catalogo);
    setBorrador((b) => ({ ...b, ...d }));
  }

  function alternarDictado() {
    if (voz.escuchando) voz.detener();
    else voz.empezar(dictado);
  }

  // Lo escaneado entra al cuadro del dictado como si lo hubiera dicho, asi
  // despues sigo dictando o escribiendo los documentos. Si ya habia dictado
  // los documentos sin el nombre, los conservo detras.
  const [escaneando, setEscaneando] = useState(false);
  function abrirEscaner() {
    voz.detener();
    setEscaneando(true);
  }
  function alEscanear(datos: DatosCedula) {
    setEscaneando(false);
    const texto = dictadoDeCedula(datos);
    const previo = dictado.trim();
    aplicarDictado(previo && !interpretarDictado(previo, catalogo).documento ? `${texto} ${previo}` : texto);
    setError("");
    setAviso(`Leído de la cédula: ${datos.apellidos} ${datos.nombres} (${datos.documento}).`);
    // Al cerrar, el foco vuelve a "Escanear cédula"; lo suelto para que el
    // Espacio arranque el dictado y no vuelva a abrir el escaner.
    requestAnimationFrame(() => (document.activeElement as HTMLElement | null)?.blur());
  }

  // Espacio prende y apaga el dictado y Enter guarda, para ir de
  // expediente en expediente sin tocar botones. El Espacio no actua
  // mientras se escribe en un campo (ahi es un espacio). Enter en los
  // campos ya guarda por ser un formulario; en el cuadro del dictado
  // tambien guarda en vez de hacer un salto de linea. En botones dejo que
  // Espacio/Enter los presionen como siempre.
  const formRef = useRef<HTMLFormElement>(null);
  const alternarRef = useRef(alternarDictado);
  alternarRef.current = alternarDictado;
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if ((e.key !== " " && e.key !== "Enter") || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      const el = e.target as HTMLElement;
      if (el.closest("button, a, select, dialog, [contenteditable]")) return;
      const enDictado = el.id === "exp-dictado";
      const enCampo = el.closest("input, textarea") !== null;
      if (e.key === " ") {
        if (enCampo || !voz.disponible) return;
        e.preventDefault();
        alternarRef.current();
      } else if (enDictado || !enCampo) {
        e.preventDefault();
        formRef.current?.requestSubmit();
      }
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [voz.disponible]);

  const paginas = paginar(borrador.documentos);
  const faltan = faltantes(borrador.documentos);
  const cuadre = cuadreCarpetas(caja.carpetas, expedientes.length);
  const editando = Boolean(borrador.id);

  function cambiarDocumentos(documentos: DocumentoExpediente[]) {
    setBorrador((b) => ({ ...b, documentos: ordenarDocumentos(documentos) }));
  }

  function limpiar() {
    voz.detener();
    setBorrador(VACIO);
    setDictado("");
    setError("");
    // Suelto el foco (quedaba en "Guardar") para que el siguiente Espacio
    // arranque el dictado del proximo expediente y no vuelva a guardar.
    (document.activeElement as HTMLElement | null)?.blur();
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!caja.id) return;
    const documento = borrador.documento.replace(/\D/g, "");
    if (!documento) return setError("Falta el número de documento.");
    if (!borrador.apellidos.trim() && !borrador.nombres.trim()) return setError("Faltan los apellidos y nombres.");
    const repetido = expedientes.find((x) => x.documento === documento && x.id !== borrador.id);
    if (repetido) return setError(`El documento ${documento} ya está en esta caja (${repetido.apellidos} ${repetido.nombres}).`);
    voz.detener();
    setGuardando(true);
    setError("");
    setAviso("");
    try {
      const quien = `${borrador.apellidos.trim()} ${borrador.nombres.trim()}`.trim();
      const envio = guardarExpediente(cedula, {
        id: borrador.id,
        cajaId: caja.id,
        cajaNumero: caja.numero,
        documento,
        apellidos: borrador.apellidos.trim(),
        nombres: borrador.nombres.trim(),
        documentos: borrador.documentos.map((d) => ({ nombre: d.nombre.trim(), paginas: Math.max(1, d.paginas) })),
        creadoEn: borrador.creadoEn ?? new Date().toISOString(),
      });
      // Sin señal, Firestore guarda el expediente en este equipo y lo sube
      // solo cuando vuelve la conexion; no hace falta quedarse esperando.
      const resultado = await Promise.race([
        envio.then(() => "subido" as const),
        new Promise<"pendiente">((listo) => setTimeout(() => listo("pendiente"), 2500)),
      ]);
      envio.catch((err) => setError(`No se pudo subir ${quien}: ${mensajeError(err)}`));
      if (nuevos.length) setPendientesLista((p) => [...p, ...nuevos.map((nombre) => ({ nombre, paginas: 1 }))]);
      setAviso(
        resultado === "subido"
          ? `Guardado: ${quien} (${documento}).`
          : `Guardado en este equipo: ${quien}. Se sube a la base cuando vuelva la conexión.`,
      );
      limpiar();
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setGuardando(false);
    }
  }

  async function borrar(id: string) {
    if (confirmarBorrado !== id) return setConfirmarBorrado(id);
    setConfirmarBorrado(null);
    try {
      await borrarExpediente(cedula, id);
      if (borrador.id === id) limpiar();
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  return (
    <div className="expedientes">
      <section className="card">
        <div className="card-head">
          <div>
            <button className="btn-text btn-sm volver" onClick={() => { limpiar(); onVolver(); }}>
              ← Todas las cajas
            </button>
            <h2>
              Caja {caja.numero} <span className="hint">· {grupoDe(caja)}</span>
            </h2>
          </div>
          <span className="hint num">
            {expedientes.length} de {caja.carpetas} carpetas <EstadoCuadre cuadre={cuadre} />
          </span>
        </div>

        <form className="form" onSubmit={guardar} ref={formRef}>
          <div className="dictado">
            <div className="dictado-barra">
              {voz.disponible && (
                <button
                  type="button"
                  className={voz.escuchando ? "btn-danger confirmar microfono" : "btn-primary microfono"}
                  onClick={alternarDictado}
                  aria-pressed={voz.escuchando}
                >
                  <span className="punto" aria-hidden />
                  {voz.escuchando ? "Detener" : dictado ? "Seguir dictando" : "Dictar expediente"}
                </button>
              )}
              <button type="button" className="btn-secondary escanear" onClick={abrirEscaner}>
                <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden>
                  <path d="M2 6V3h3M15 3h3v3M18 14v3h-3M5 17H2v-3M5 7v6M8 7v6M10 7v6M13 7v6M15 7v6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
                Escanear cédula
              </button>
              <span className="hint">
                Ej.: “uno cero nueve seis tres siete dos ocho cuatro cinco, Mendoza Torres Hernando, hasta el ICFES, falta
                diploma, adicional certificado de notas dos páginas”. El número puedes decirlo cifra por cifra.
                {voz.disponible && <> <kbd>Espacio</kbd> inicia y detiene el dictado.</>} <kbd>Enter</kbd> guarda el expediente.
                {" "}Con <strong>Escanear cédula</strong> se leen el número, los apellidos y los nombres de la cédula o su fotocopia, por el frente o por el reverso.
              </span>
            </div>
            <label htmlFor="exp-dictado" className="sr-only">Dictado</label>
            <textarea
              id="exp-dictado"
              rows={3}
              value={dictado}
              onChange={(e) => aplicarDictado(e.target.value)}
              placeholder={voz.disponible ? "Lo que dictes aparece aquí; también puedes escribirlo." : "Escribe o dicta con el micrófono del teclado."}
            />
            {voz.error && <div className="error-msg">{voz.error}</div>}
          </div>

          <div className="form-grid tres">
            <div className="field">
              <label htmlFor="exp-doc">Número de documento</label>
              <input id="exp-doc" inputMode="numeric" value={borrador.documento} onChange={(e) => setBorrador({ ...borrador, documento: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="exp-ape">Apellidos</label>
              <input id="exp-ape" value={borrador.apellidos} onChange={(e) => setBorrador({ ...borrador, apellidos: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="exp-nom">Nombres</label>
              <input id="exp-nom" value={borrador.nombres} onChange={(e) => setBorrador({ ...borrador, nombres: e.target.value })} />
            </div>
          </div>

          <div className="field">
            <span className="etiqueta-campo">Documentos y páginas</span>
            <div className="acciones hasta">
              <span className="hint">Tiene hasta:</span>
              {CORTOS.map((corto, i) => (
                <button
                  key={corto}
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={(e) => {
                    soltarFocoSiEsClic(e);
                    cambiarDocumentos([
                      ...hastaDocumento(i, nivelDe(borrador.documentos)),
                      ...borrador.documentos.filter((d) => posicionEnSecuencia(d.nombre) < 0),
                    ]);
                  }}
                >
                  {corto}
                </button>
              ))}
            </div>
            <ol className="lista-documentos">
              {paginas.map((d, i) => (
                // La llave es la posicion, no el nombre: con el nombre, cada
                // tecla creaba una fila nueva y se perdia el cursor.
                <li key={i}>
                  <span className="pagina num">Pág. {textoPaginas(d)}</span>
                  <input
                    aria-label="Documento"
                    value={d.nombre}
                    onChange={(e) =>
                      setBorrador({ ...borrador, documentos: borrador.documentos.map((x, j) => (j === i ? { ...x, nombre: e.target.value } : x)) })
                    }
                  />
                  <label className="cuantas">
                    <input
                      type="number"
                      min={1}
                      inputMode="numeric"
                      aria-label={`Páginas de ${d.nombre}`}
                      value={d.paginas}
                      onChange={(e) =>
                        setBorrador({
                          ...borrador,
                          documentos: borrador.documentos.map((x, j) => (j === i ? { ...x, paginas: Math.max(1, Number(e.target.value) || 1) } : x)),
                        })
                      }
                    />
                    {d.paginas === 1 ? "pág." : "págs."}
                  </label>
                  <button
                    type="button"
                    className="btn-text btn-sm"
                    aria-label={`Quitar ${d.nombre}`}
                    onClick={(e) => {
                      soltarFocoSiEsClic(e);
                      cambiarDocumentos(borrador.documentos.filter((_, j) => j !== i));
                    }}
                  >
                    Quitar
                  </button>
                </li>
              ))}
            </ol>
            <div className="acciones">
              <datalist id="catalogo-adicionales">
                {catalogo.filter((t) => posicionEnSecuencia(t) < 0).map((t) => <option key={t} value={t} />)}
              </datalist>
              <input
                className="entrada-adicional"
                placeholder="Documento adicional (escribe para ver la lista)"
                list="catalogo-adicionales"
                aria-label="Documento adicional"
                value={nuevoAdicional}
                onChange={(e) => setNuevoAdicional(e.target.value)}
              />
              <button
                type="button"
                className="btn-secondary btn-sm"
                disabled={!nuevoAdicional.trim()}
                onClick={(e) => {
                  soltarFocoSiEsClic(e);
                  cambiarDocumentos([...borrador.documentos, { nombre: aCatalogo(nuevoAdicional.trim(), catalogo), paginas: 1 }]);
                  setNuevoAdicional("");
                }}
              >
                Agregar
              </button>
            </div>
            <span className="hint">{faltan.length ? `Faltan: ${faltan.join(", ")}.` : "Tiene todos los documentos de la secuencia."}</span>
            {nuevos.length > 0 && (
              <div className="aviso-catalogo" role="status">
                <span>
                  {nuevos.length === 1 ? "Este documento no está" : "Estos documentos no están"} en la lista de la base:{" "}
                  <strong>{nuevos.join(", ")}</strong>. ¿{nuevos.length === 1 ? "Lo" : "Los"} agrego a la lista?
                </span>
                <span className="acciones">
                  <button type="button" className="btn-secondary btn-sm" onClick={sumarALista} disabled={agregandoLista}>
                    {agregandoLista ? "Agregando…" : "Sí, agregar a la lista"}
                  </button>
                  <button
                    type="button"
                    className="btn-text btn-sm"
                    onClick={() => setNoAgregar((n) => [...n, ...nuevos.map((x) => x.toLowerCase())])}
                    disabled={agregandoLista}
                  >
                    No, solo en este expediente
                  </button>
                </span>
              </div>
            )}
          </div>

          {error && <div className="error-msg">{error}</div>}
          {aviso && !error && <div className="ok-msg" role="status">{aviso}</div>}
          <div className="acciones">
            <button className="btn-primary" type="submit" disabled={guardando}>
              {guardando ? "Guardando…" : editando ? "Guardar cambios" : "Guardar expediente"}
            </button>
            {(editando || dictado) && (
              <button className="btn-secondary" type="button" onClick={limpiar} disabled={guardando}>
                {editando ? "Cancelar edición" : "Limpiar"}
              </button>
            )}
          </div>
        </form>
        {escaneando && <EscanerCedula onLeido={alEscanear} onCerrar={() => setEscaneando(false)} />}
      </section>

      <section className="card tabla-card">
        <div className="card-head">
          <h2>Expedientes de la caja {caja.numero}</h2>
          <ExportarCaja caja={caja} dictados={expedientes} catalogo={catalogo} />
        </div>
        {expedientes.length > 0 && (
          <div style={{ padding: "0 20px 14px" }}>
            <EnlaceBase caja={caja} dictados={expedientes} autor={{ cedula, nombre, idPublico }} />
          </div>
        )}
        {(cuadre.faltan > 0 || cuadre.sobran > 0) && (
          <div className={`alerta-cuadre${cuadre.sobran ? " sobran" : ""}`} role="status">
            {textoCuadre(cuadre)}
          </div>
        )}
        {!expedientes.length ? (
          <div className="vacio">Aún no hay expedientes dictados en esta caja.</div>
        ) : (
          <TablaPorPaginas
            expedientes={expedientes}
            confirmarBorrado={confirmarBorrado}
            onEditar={(x) => {
              setBorrador({ ...x });
              setDictado("");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onBorrar={borrar}
          />
        )}
      </section>
    </div>
  );
}


// Etiqueta con cuantas carpetas faltan o sobran en la caja.
function EstadoCuadre({ cuadre }: { cuadre: ReturnType<typeof cuadreCarpetas> }) {
  if (cuadre.faltan) return <span className="pill progress">Faltan {cuadre.faltan}</span>;
  if (cuadre.sobran) return <span className="pill sobran">{cuadre.sobran} de más</span>;
  return <span className="pill done">Completa</span>;
}

// Con el mouse, un boton que se queda con el foco se "come" el siguiente
// Espacio. Si el clic fue con mouse (detail > 0) lo suelto; con teclado lo
// dejo, para no romper la navegacion con Tab.
function soltarFocoSiEsClic(e: React.MouseEvent<HTMLElement>) {
  if (e.detail > 0) e.currentTarget.blur();
}

interface PropsTabla {
  expedientes: Expediente[];
  confirmarBorrado: string | null;
  onEditar: (x: Expediente) => void;
  onBorrar: (id: string) => void;
}

// Una fila por expediente y una columna por pagina: debajo del 1, 2, 3...
// va el documento que ocupa esa pagina. Tantas columnas como tenga el
// expediente mas largo de la caja.
function TablaPorPaginas({ expedientes, confirmarBorrado, onEditar, onBorrar }: PropsTabla) {
  const filas = expedientes.map((x) => ({ x, paginas: documentoPorPagina(x.documentos) }));
  const columnas = Math.max(...filas.map((f) => f.paginas.length), SECUENCIA.length);

  return (
    <div className="tabla-desliza">
      <table className="tabla-paginas">
        <thead>
          <tr>
            <th>#</th>
            <th>Documento</th>
            <th>Apellidos</th>
            <th>Nombres</th>
            <th>Faltan</th>
            {Array.from({ length: columnas }, (_, i) => (
              <th key={i} className="pag">{i + 1}</th>
            ))}
            <th><span className="sr-only">Acciones</span></th>
          </tr>
        </thead>
        <tbody>
          {filas.map(({ x, paginas }, n) => (
            <tr key={x.id}>
              <td className="num">{n + 1}</td>
              <td className="num">{x.documento}</td>
              <td>{x.apellidos}</td>
              <td>{x.nombres}</td>
              <td className="faltan">{faltantes(x.documentos).join(", ") || "—"}</td>
              {Array.from({ length: columnas }, (_, i) => {
                const p = paginas[i];
                return (
                  <td key={i} className={p?.continua ? "pag continua" : "pag"} title={p?.nombre}>
                    {p ? tipoCorto(p.nombre) : ""}
                  </td>
                );
              })}
              <td>
                <div className="acciones-fila">
                  <button className="btn-secondary btn-sm" onClick={() => onEditar(x)}>Editar</button>
                  <button className={`btn-danger btn-sm${confirmarBorrado === x.id ? " confirmar" : ""}`} onClick={() => onBorrar(x.id!)}>
                    {confirmarBorrado === x.id ? "¿Borrar?" : "Borrar"}
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Boton para exportar los expedientes de esta caja en formato RegistroDoc:
// los datos de la base con los documentos y folios dictados. Los dictados
// que aun no estan enlazados (o no estan en la base) tambien salen.
function ExportarCaja({ caja, dictados, catalogo }: { caja: Caja; dictados: Expediente[]; catalogo: string[] }) {
  const [estado, setEstado] = useState("");
  if (!caja.anioDocumentos) return null;
  async function exportar() {
    setEstado("…");
    try {
      const base = await leerBase(caja.anioDocumentos!);
      const filas = filasParaExportar([caja], dictados, base, catalogo);
      if (!filas.length) return setEstado("Aún no hay expedientes registrados en esta caja.");
      const { exportarRegistroDoc, RELLENO_HERNANDO } = await import("../lib/exportarRegistroDoc");
      const clase = caja.clasificacion === "ACTIVA" ? "activa" : "inactiva";
      await exportarRegistroDoc(caja.anioDocumentos!, filas, `registrodoc-${caja.anioDocumentos}-${clase}-caja-${caja.numero}`, undefined, RELLENO_HERNANDO);
      const enBase = new Set(base.map((e) => e.documento));
      const fuera = dictados.filter((d) => !enBase.has(d.documento)).length;
      setEstado(fuera ? `${fuera} no ${fuera === 1 ? "está" : "están"} en la base: ${fuera === 1 ? "sale" : "salen"} solo con lo dictado.` : "");
    } catch {
      setEstado("No se pudo generar el Excel.");
    }
  }
  return (
    <span className="acciones">
      <button className="btn-secondary btn-sm" onClick={exportar} disabled={estado === "…"}>
        {estado === "…" ? "Generando…" : `Exportar caja ${caja.numero}`}
      </button>
      {estado && estado !== "…" && <span className="hint">{estado}</span>}
    </span>
  );
}
