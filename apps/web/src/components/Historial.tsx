// Pestaña Historial: las cajas del monitor.

import { useEffect, useRef, useState } from "react";
import type { Caja, MonitorPublico } from "@bitacora/core";
import { formatoCorto, hoyStr, listaNatural, mismaCaja, nombreGrupo, ordenarRecientes, posiblesDuplicados } from "@bitacora/core";
import { actualizarCaja, eliminarCaja, mensajeError, registrarCajaAnterior } from "../lib/repo";
import { EstadoPill } from "./EstadoPill";

interface Props {
  cedula: string;
  cajas: Caja[];
  companeros: MonitorPublico[];
}

// "nueva" abre la misma ventana de edicion pero vacia, para registrar cajas
// que hice antes de empezar a usar la bitacora.
type Edicion = Caja | "nueva" | null;

// Tabla de todas las cajas del monitor, con editar y registrar anteriores.
export function Historial({ cedula, cajas, companeros }: Props) {
  const [editando, setEditando] = useState<Edicion>(null);
  const ordenadas = ordenarRecientes(cajas);

  return (
    <div className="card tabla-card">
      <div className="card-head">
        <h2>Historial de cajas</h2>
        <div className="acciones">
          <span className="hint">{cajas.length} {cajas.length === 1 ? "caja" : "cajas"} · la más reciente arriba</span>
          <button className="btn-secondary btn-sm" onClick={() => setEditando("nueva")}>
            + Registrar caja anterior
          </button>
        </div>
      </div>
      {!ordenadas.length ? (
        <div className="vacio">
          Aún no hay cajas registradas. Si ya llevabas cajas antes de usar la bitácora, regístralas con
          “Registrar caja anterior”.
        </div>
      ) : (
        <table className="tabla-historial">
          <thead>
            <tr>
              <th>Caja</th>
              <th className="right">Carpetas</th>
              <th>Inicio</th>
              <th>Fin</th>
              <th>Estado</th>
              <th className="right">Año doc.</th>
              <th>Clasificación</th>
              <th><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {ordenadas.map((caja) => (
              <tr key={caja.id ?? caja.numero}>
                <td data-label="Caja" className="caja-num num">{caja.numero}</td>
                <td data-label="Carpetas" className="right num">{caja.carpetas}</td>
                <td data-label="Inicio" className="num">{formatoCorto(caja.fechaInicio)}</td>
                <td data-label="Fin" className="num">{caja.fechaFin ? formatoCorto(caja.fechaFin) : "—"}</td>
                <td data-label="Estado" className="estado-celda"><span><EstadoPill estado={caja.estado} /></span></td>
                <td data-label="Año doc." className="right num">{caja.anioDocumentos ?? "—"}</td>
                <td data-label="Clasificación">{caja.clasificacion === "ACTIVA" ? "Activa" : caja.clasificacion ? "Inactiva" : "—"}</td>
                <td className="right acciones-celda">
                  <button className="btn-secondary btn-sm" onClick={() => setEditando(caja)}>
                    Editar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {editando && (
        <EditarCaja
          cedula={cedula}
          caja={editando === "nueva" ? null : editando}
          otraEnCurso={
            cajas.find((c) => c.estado === "en_progreso" && (editando === "nueva" || c.id !== editando.id)) ?? null
          }
          companeros={editando === "nueva" ? companeros : []}
          misCajas={cajas}
          onCerrar={() => setEditando(null)}
        />
      )}
    </div>
  );
}

interface PropsEdicion {
  cedula: string;
  // null = caja anterior que se registra por primera vez
  caja: Caja | null;
  otraEnCurso: Caja | null;
  companeros: MonitorPublico[];
  misCajas: Caja[];
  onCerrar: () => void;
}

// Editar en una ventana aparte en vez de dentro de la fila: la fila con
// siete campos abiertos obligaba a deslizar de lado para llegar a Guardar.
function EditarCaja({ cedula, caja, otraEnCurso, companeros, misCajas, onCerrar }: PropsEdicion) {
  const dialogoRef = useRef<HTMLDialogElement>(null);
  const esNueva = caja === null;
  const [numero, setNumero] = useState(caja?.numero ?? "");
  const [carpetas, setCarpetas] = useState(caja?.carpetas.toString() ?? "");
  const [inicio, setInicio] = useState(caja?.fechaInicio ?? "");
  const [fin, setFin] = useState(caja?.fechaFin ?? "");
  const [anio, setAnio] = useState(caja?.anioDocumentos?.toString() ?? "");
  const [clasificacion, setClasificacion] = useState(caja?.clasificacion ?? "INACTIVA");
  const [guardando, setGuardando] = useState(false);
  const [confirmarBorrado, setConfirmarBorrado] = useState(false);
  const [error, setError] = useState("");
  // Compañeros que ya tienen esta misma caja: hasta que diga si es la
  // misma o es otra, no guardo.
  const [duplicados, setDuplicados] = useState<MonitorPublico[]>([]);
  const hoy = hoyStr();

  useEffect(() => {
    dialogoRef.current?.showModal();
  }, []);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    await validarYGuardar(undefined);
  }

  // compartidaCon: undefined = aun no pregunte por duplicados; null = es
  // otra caja; un id = es la misma caja que la de ese compañero.
  async function validarYGuardar(compartidaCon: string | null | undefined) {
    setError("");
    const numeroLimpio = numero.trim();
    const carpetasNum = Number(carpetas);
    const anioNum = anio ? Number(anio) : null;
    if (!Number.isInteger(carpetasNum) || carpetasNum < 1) {
      return setError("Las carpetas deben ser un número entero mayor que cero.");
    }
    if (anioNum !== null && (!Number.isInteger(anioNum) || anioNum < 1900)) {
      return setError("El año de los documentos no es válido.");
    }
    if (esNueva && !numeroLimpio) return setError("Escribe el número de la caja.");
    if (!inicio) return setError("La fecha de inicio es obligatoria.");
    if (fin && fin < inicio) return setError("La fecha de fin no puede ser antes del inicio.");
    if (esNueva && (inicio > hoy || (fin && fin > hoy))) return setError("Las fechas no pueden ser posteriores a hoy.");
    // Quitarle la fecha de fin a una caja la vuelve a dejar en curso, y la
    // jornada de hoy solo sabe trabajar con una caja en curso a la vez.
    if (!fin && otraEnCurso) {
      return setError(
        esNueva
          ? `La caja ${otraEnCurso.numero} ya está en curso: ponle a esta la fecha en que la terminaste.`
          : `La caja ${otraEnCurso.numero} ya está en curso; termínala antes de reabrir esta.`,
      );
    }
    // El mismo numero puede repetirse en otra vigencia o clasificacion,
    // pero no dos veces en la misma.
    const identidad = { numero: esNueva ? numeroLimpio : caja.numero, anioDocumentos: anioNum, clasificacion };
    if (misCajas.some((c) => c.id !== caja?.id && mismaCaja(c, { ...identidad, carpetas: 0, fechaInicio: "", fechaFin: null }))) {
      return setError(
        `Ya tienes registrada la caja ${identidad.numero}` +
          (anioNum !== null ? ` de ${nombreGrupo({ anio: anioNum, clasificacion: clasificacion as "ACTIVA" | "INACTIVA" })}` : "") +
          ". Revisa el número, el año o la clasificación.",
      );
    }
    if (esNueva && compartidaCon === undefined) {
      const repetidos = posiblesDuplicados("", companeros, numeroLimpio, anioNum, clasificacion);
      if (repetidos.length) return setDuplicados(repetidos);
    }
    setDuplicados([]);
    setGuardando(true);
    const datos = {
      carpetas: carpetasNum,
      fechaInicio: inicio,
      fechaFin: fin || null,
      estado: fin ? ("terminada" as const) : ("en_progreso" as const),
      anioDocumentos: anioNum,
      clasificacion,
    };
    try {
      if (esNueva) {
        await registrarCajaAnterior(cedula, {
          ...datos,
          numero: numeroLimpio,
          monitorCedula: cedula,
          compartidaCon: compartidaCon ?? null,
        });
      } else {
        await actualizarCaja(cedula, caja, datos);
      }
      onCerrar();
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setGuardando(false);
    }
  }

  // Borrar pide un segundo clic en el mismo boton en vez de un confirm()
  // del navegador, que en celular se ve fuera de lugar.
  async function borrar() {
    if (!caja) return;
    if (!confirmarBorrado) return setConfirmarBorrado(true);
    setGuardando(true);
    try {
      await eliminarCaja(cedula, caja);
      onCerrar();
    } catch (err) {
      setError(mensajeError(err));
      setGuardando(false);
    }
  }

  return (
    <dialog
      ref={dialogoRef}
      className="modal"
      onClose={onCerrar}
      onClick={(e) => { if (e.target === dialogoRef.current) onCerrar(); }}
      aria-labelledby="titulo-edicion"
    >
      <form onSubmit={guardar} onChange={() => setDuplicados([])}>
        <div className="modal-cuerpo">
          <div>
            <div className="eyebrow">{esNueva ? "Registrar caja anterior" : "Editar registro"}</div>
            <h2 id="titulo-edicion">{esNueva ? "Caja que ya trabajaste" : `Caja ${caja.numero}`}</h2>
          </div>
          {esNueva && (
            <p className="hint" style={{ margin: 0 }}>
              Para las cajas que hiciste antes de empezar a usar la bitácora. Pon las fechas reales en que la trabajaste.
            </p>
          )}
          <div className="form-grid">
            {esNueva && (
              <div className="field">
                <label htmlFor="ed-numero">Número de caja</label>
                <input id="ed-numero" value={numero} onChange={(e) => setNumero(e.target.value)} type="number" min={1} inputMode="numeric" autoFocus />
              </div>
            )}
            <div className="field">
              <label htmlFor="ed-carpetas">Carpetas</label>
              <input id="ed-carpetas" value={carpetas} onChange={(e) => setCarpetas(e.target.value)} type="number" min={1} inputMode="numeric" />
            </div>
            <div className="field">
              <label htmlFor="ed-anio">Año de los documentos</label>
              <input id="ed-anio" value={anio} onChange={(e) => setAnio(e.target.value)} type="number" min={1900} inputMode="numeric" />
            </div>
            <div className="field">
              <label htmlFor="ed-inicio">Fecha de inicio</label>
              <input id="ed-inicio" value={inicio} onChange={(e) => setInicio(e.target.value)} type="date" max={esNueva ? hoy : undefined} />
            </div>
            <div className="field">
              <label htmlFor="ed-fin">Fecha de fin</label>
              <input id="ed-fin" value={fin} onChange={(e) => setFin(e.target.value)} type="date" max={esNueva ? hoy : undefined} />
            </div>
            <div className="field">
              <label htmlFor="ed-clasif">Clasificación</label>
              <select id="ed-clasif" value={clasificacion} onChange={(e) => setClasificacion(e.target.value)}>
                <option value="ACTIVA">Activa</option>
                <option value="INACTIVA">Inactiva</option>
              </select>
            </div>
          </div>
          <div className="hint">
            {fin ? "Con fecha de fin, la caja queda como terminada." : "Sin fecha de fin, la caja queda en curso."}
          </div>
          {error && <div className="error-msg">{error}</div>}
          {duplicados.length > 0 && (
            <div className="alerta-duplicado" role="alert">
              <p>
                La caja <strong>{numero.trim()}</strong> de{" "}
                {nombreGrupo({ anio: Number(anio), clasificacion: clasificacion as "ACTIVA" | "INACTIVA" })} también la tiene
                registrada {listaNatural(duplicados.map((m) => m.nombre))}. ¿Es la misma caja o es otra?
              </p>
              <div className="acciones">
                <button type="button" className="btn-primary btn-sm" disabled={guardando} onClick={() => validarYGuardar(duplicados[0].id)}>
                  Es la misma caja
                </button>
                <button type="button" className="btn-secondary btn-sm" disabled={guardando} onClick={() => validarYGuardar(null)}>
                  Es otra caja
                </button>
              </div>
            </div>
          )}
        </div>
        <div className="modal-pie">
          {!esNueva && (
            <button
              type="button"
              className={`btn-danger${confirmarBorrado ? " confirmar" : ""}`}
              onClick={borrar}
              disabled={guardando}
            >
              {confirmarBorrado ? "Sí, eliminar caja" : "Eliminar"}
            </button>
          )}
          <div className="derecha">
            <button type="button" className="btn-secondary" onClick={onCerrar} disabled={guardando}>
              Cancelar
            </button>
            <button type="submit" className="btn-primary" disabled={guardando || duplicados.length > 0}>
              {guardando ? "Guardando…" : esNueva ? "Registrar caja" : "Guardar"}
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
