// Ventana con el detalle de un expediente de la base: todos sus campos,
// sus documentos, sus alertas y su log de cambios.

import { useEffect, useRef, useState } from "react";
import type { DocumentoRegistro, ExpedienteBase, FilaRegistro } from "@bitacora/core";
import { CAMPOS_REGISTRO, MOTIVOS_CORRECCION, SIN_CAJA, TEXTO_ALERTA, alertas, cambiosExpediente, clasificacionDeEstado } from "@bitacora/core";
import { corregirDocumento, escucharLog, guardarExpedienteBase, type Autor, type EntradaLog } from "../lib/base";

interface Props {
  vigencia: number;
  expediente: ExpedienteBase;
  catalogo: string[];
  puedeEditar: boolean;
  // Solo RyC confirma cajas y acepta clasificaciones distintas.
  esRyc: boolean;
  existe: (documento: string) => boolean;
  autor: Autor;
  onCerrar: () => void;
}

// El numero de documento es la llave del expediente en la base: no se
// edita aqui (si esta mal, es un expediente distinto).
const EDITABLES = CAMPOS_REGISTRO.filter((c) => c.campo !== "documento");

// Todo el expediente con las columnas del RegistroDoc, sus documentos (tipo
// de la hoja Listas, fecha y folio) y el log de quien lo modifico.
export function DetalleExpediente({ vigencia, expediente, catalogo, puedeEditar, esRyc, existe, autor, onCerrar }: Props) {
  const dialogoRef = useRef<HTMLDialogElement>(null);
  const [borrador, setBorrador] = useState<ExpedienteBase>(expediente);
  const [log, setLog] = useState<EntradaLog[] | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [guardado, setGuardado] = useState(false);

  useEffect(() => {
    dialogoRef.current?.showModal();
  }, []);
  useEffect(() => escucharLog(vigencia, expediente.documento, setLog), [vigencia, expediente.documento]);

  const campo = (c: keyof FilaRegistro, valor: string) => {
    setGuardado(false);
    setBorrador((b) => {
      const nuevo = { ...b, [c]: valor.trim() === "" ? (c === "nombre" || c === "apellido1" || c === "apellido2" ? "" : null) : valor };
      // Si se mueve de caja, la confirmacion anterior ya no vale.
      if (c === "caja" && valor !== (b.caja ?? "")) nuevo.cajaConfirmada = false;
      return nuevo;
    });
  };
  const cambiarDoc = (i: number, cambios: Partial<DocumentoRegistro>) => {
    setGuardado(false);
    setBorrador((b) => ({ ...b, documentos: b.documentos.map((d, j) => (j === i ? { ...d, ...cambios } : d)) }));
  };

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError("");
    try {
      const limpio: ExpedienteBase = {
        ...borrador,
        documentos: borrador.documentos
          .map((d) => ({ tipo: d.tipo.trim(), fecha: d.fecha?.trim() || null, folio: d.folio?.trim() || null }))
          .filter((d) => d.tipo || d.fecha || d.folio),
      };
      await guardarExpedienteBase(vigencia, expediente, limpio, autor);
      setGuardado(true);
    } catch (err) {
      setError(err instanceof Error && err.message.includes("ya no está") ? err.message : "No se pudo guardar. Revisa tu conexión.");
    } finally {
      setGuardando(false);
    }
  }

  const alertasActuales = alertas(borrador);
  // Si no hay nada distinto a lo guardado, el boton de guardar no hace nada.
  const hayCambios = cambiosExpediente(expediente, borrador).length > 0;
  const esperada = clasificacionDeEstado(borrador.estado);

  return (
    <dialog
      ref={dialogoRef}
      className="modal modal-ancho"
      onClose={onCerrar}
      onClick={(e) => { if (e.target === dialogoRef.current) onCerrar(); }}
      aria-labelledby="titulo-detalle"
    >
      <form onSubmit={guardar}>
        <div className="modal-cuerpo">
          <div>
            <div className="eyebrow">
              Vigencia {vigencia} · {expediente.cajaOrigen === SIN_CAJA ? "sin caja de origen" : `caja de origen ${expediente.cajaOrigen}`}
              {expediente.unido && " · unido (venía repetido en el Excel)"}
            </div>
            <h2 id="titulo-detalle" className="num">{expediente.documento}</h2>
          </div>

          <label className={`casilla revisado-toggle${borrador.revisado ? " activo" : ""}`}>
            <input
              type="checkbox"
              checked={borrador.revisado}
              disabled={!puedeEditar}
              onChange={(e) => { setGuardado(false); setBorrador({ ...borrador, revisado: e.target.checked }); }}
            />
            Revisado y organizado (la fila se resalta con color)
          </label>
          {alertasActuales.length > 0 && (
            <div className="alerta-cuadre" role="status" style={{ margin: 0 }}>
              {alertasActuales.map((a) => TEXTO_ALERTA[a]).join(" · ")}
              {alertasActuales.includes("caja-por-confirmar") && ": escribe en CAJA la caja donde quedó organizado."}
            </div>
          )}

          {expediente.documentoAnterior && (
            <div className="hint">
              Documento corregido: antes <span className="num">{expediente.documentoAnterior}</span> · {expediente.motivoCorreccion}
            </div>
          )}
          {puedeEditar && <CorregirDocumento vigencia={vigencia} expediente={expediente} existe={existe} autor={autor} onHecho={onCerrar} />}

          <div className="form-grid tres">
            {EDITABLES.map(({ campo: c, titulo }) => (
              <div className="field" key={c}>
                <label htmlFor={`d-${c}`}>{titulo}</label>
                <input
                  id={`d-${c}`}
                  value={String(borrador[c] ?? "")}
                  readOnly={!puedeEditar}
                  onChange={(e) => campo(c, e.target.value)}
                />
              </div>
            ))}
            <div className="field">
              <label htmlFor="d-clasif">Clasificación de la caja</label>
              <select
                id="d-clasif"
                value={borrador.clasificacionCaja ?? ""}
                disabled={!puedeEditar}
                onChange={(e) => {
                  setGuardado(false);
                  const v = e.target.value as "ACTIVA" | "INACTIVA" | "";
                  setBorrador({ ...borrador, clasificacionCaja: v || null, clasificacionAceptada: v === (borrador.clasificacionCaja ?? "") ? borrador.clasificacionAceptada : false });
                }}
              >
                <option value="">—</option>
                <option value="ACTIVA">Activa</option>
                <option value="INACTIVA">Inactiva</option>
              </select>
              {esperada && <span className="hint">Por su Estado le corresponde {esperada === "ACTIVA" ? "Activa" : "Inactiva"}.</span>}
            </div>
          </div>

          {esRyc && (
            <div className="acciones">
              <label className="casilla">
                <input
                  type="checkbox"
                  checked={borrador.cajaConfirmada ?? false}
                  onChange={(e) => { setGuardado(false); setBorrador({ ...borrador, cajaConfirmada: e.target.checked }); }}
                />
                Caja confirmada por RyC
              </label>
              {borrador.clasificacionCaja && esperada && borrador.clasificacionCaja !== esperada && (
                <label className="casilla">
                  <input
                    type="checkbox"
                    checked={borrador.clasificacionAceptada ?? false}
                    onChange={(e) => { setGuardado(false); setBorrador({ ...borrador, clasificacionAceptada: e.target.checked }); }}
                  />
                  Aceptar que quede en una caja de otra clasificación
                </label>
              )}
            </div>
          )}

          <div className="field">
            <span className="etiqueta-campo">Documentos del expediente</span>
            <datalist id="catalogo-tipos">
              {catalogo.map((t) => <option key={t} value={t} />)}
            </datalist>
            <ol className="lista-documentos">
              {borrador.documentos.map((d, i) => (
                <li key={i} className="doc-registro">
                  <span className="pagina num">{i + 1}</span>
                  <input aria-label="Tipo documental" list="catalogo-tipos" value={d.tipo} readOnly={!puedeEditar} onChange={(e) => cambiarDoc(i, { tipo: e.target.value })} />
                  <input aria-label="Fecha (dd/mm/aaaa)" placeholder="dd/mm/aaaa" value={d.fecha ?? ""} readOnly={!puedeEditar} onChange={(e) => cambiarDoc(i, { fecha: e.target.value })} />
                  <input aria-label="Folio" placeholder="Folio" value={d.folio ?? ""} readOnly={!puedeEditar} onChange={(e) => cambiarDoc(i, { folio: e.target.value })} />
                  {puedeEditar && (
                    <button type="button" className="btn-text btn-sm" onClick={() => { setGuardado(false); setBorrador({ ...borrador, documentos: borrador.documentos.filter((_, j) => j !== i) }); }}>
                      Quitar
                    </button>
                  )}
                </li>
              ))}
            </ol>
            {puedeEditar && (
              <div>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => setBorrador({ ...borrador, documentos: [...borrador.documentos, { tipo: "", fecha: null, folio: null }] })}
                >
                  + Agregar documento
                </button>
              </div>
            )}
          </div>

          <div className="field">
            <span className="etiqueta-campo">Log de cambios</span>
            {log === null ? (
              <span className="hint">Cargando…</span>
            ) : !log.length ? (
              <span className="hint">
                Sin cambios en la app{expediente.actualizadoPor ? "" : ": así vino del Excel"}.
              </span>
            ) : (
              <ul className="log">
                {log.map((l) => (
                  <li key={l.id}>
                    <div className="quien">
                      <strong>{l.porNombre}</strong> · {new Date(l.en).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" })}
                    </div>
                    {l.cambios.map((c, i) => (
                      <div key={i} className="cambio">
                        <span className="k">{c.campo}:</span> <del>{c.antes}</del> → <span>{c.despues}</span>
                      </div>
                    ))}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {error && <div className="error-msg">{error}</div>}
          {guardado && <div className="ok-msg">Guardado. Quedó registrado en el log.</div>}
        </div>
        <div className="modal-pie">
          <div className="derecha">
            <button type="button" className="btn-secondary" onClick={onCerrar}>Cerrar</button>
            {puedeEditar && (
              <button type="submit" className="btn-primary" disabled={guardando || !hayCambios}>
                {guardando ? "Guardando…" : hayCambios ? "Guardar cambios" : "Sin cambios"}
              </button>
            )}
          </div>
        </div>
      </form>
    </dialog>
  );
}

// Si el numero de documento estaba mal en la base, se corrige dejando el
// numero anterior y el motivo (queda en el log con los dos numeros).
function CorregirDocumento({
  vigencia, expediente, existe, autor, onHecho,
}: {
  vigencia: number;
  expediente: ExpedienteBase;
  existe: (documento: string) => boolean;
  autor: Autor;
  onHecho: () => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [nuevo, setNuevo] = useState("");
  const [motivo, setMotivo] = useState(MOTIVOS_CORRECCION[0]);
  const [nota, setNota] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  if (!abierto) {
    return (
      <div>
        <button type="button" className="btn-text btn-sm" style={{ paddingInline: 0 }} onClick={() => setAbierto(true)}>
          ¿El número de documento está mal? Corregirlo
        </button>
      </div>
    );
  }

  async function corregir() {
    const limpio = nuevo.replace(/\D/g, "");
    if (!limpio) return setError("Escribe el número correcto.");
    if (limpio === expediente.documento) return setError("Es el mismo número.");
    if (existe(limpio)) return setError(`El documento ${limpio} ya está en la base de ${vigencia}.`);
    if (motivo === "Otro" && !nota.trim()) return setError("Explica el motivo.");
    setGuardando(true);
    setError("");
    try {
      await corregirDocumento(vigencia, expediente, limpio, nota.trim() ? `${motivo}: ${nota.trim()}` : motivo, autor);
      onHecho();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo corregir.");
      setGuardando(false);
    }
  }

  return (
    <div className="alerta-duplicado">
      <strong>Corregir número de documento</strong>
      <div className="form-grid tres">
        <div className="field">
          <label htmlFor="c-nuevo">Número correcto</label>
          <input id="c-nuevo" inputMode="numeric" value={nuevo} onChange={(e) => setNuevo(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="c-motivo">Motivo</label>
          <select id="c-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)}>
            {MOTIVOS_CORRECCION.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="c-nota">Nota {motivo === "Otro" ? "" : "(opcional)"}</label>
          <input id="c-nota" value={nota} onChange={(e) => setNota(e.target.value)} />
        </div>
      </div>
      {error && <div className="error-msg">{error}</div>}
      <div className="acciones">
        <button type="button" className="btn-primary btn-sm" onClick={corregir} disabled={guardando}>
          {guardando ? "Corrigiendo…" : "Corregir"}
        </button>
        <button type="button" className="btn-secondary btn-sm" onClick={() => setAbierto(false)} disabled={guardando}>Cancelar</button>
      </div>
    </div>
  );
}
