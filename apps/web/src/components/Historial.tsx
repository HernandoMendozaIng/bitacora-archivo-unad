import { useEffect, useRef, useState } from "react";
import type { Caja } from "@bitacora/core";
import { formatoCorto, ordenarRecientes } from "@bitacora/core";
import { actualizarCaja, eliminarCaja, mensajeError } from "../lib/repo";
import { EstadoPill } from "./EstadoPill";

interface Props {
  cedula: string;
  cajas: Caja[];
}

export function Historial({ cedula, cajas }: Props) {
  const [editando, setEditando] = useState<Caja | null>(null);
  const ordenadas = ordenarRecientes(cajas);

  return (
    <div className="card tabla-card">
      <div className="card-head">
        <h2>Historial de cajas</h2>
        <span className="hint">{cajas.length} {cajas.length === 1 ? "caja" : "cajas"} · la más reciente arriba</span>
      </div>
      {!ordenadas.length ? (
        <div className="vacio">Aún no hay cajas registradas.</div>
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
              <tr key={caja.numero}>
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
          caja={editando}
          otraEnCurso={cajas.find((c) => c.estado === "en_progreso" && c.numero !== editando.numero) ?? null}
          onCerrar={() => setEditando(null)}
        />
      )}
    </div>
  );
}

interface PropsEdicion {
  cedula: string;
  caja: Caja;
  otraEnCurso: Caja | null;
  onCerrar: () => void;
}

// Editar en una ventana aparte en vez de dentro de la fila: la fila con
// siete campos abiertos obligaba a deslizar de lado para llegar a Guardar.
function EditarCaja({ cedula, caja, otraEnCurso, onCerrar }: PropsEdicion) {
  const dialogoRef = useRef<HTMLDialogElement>(null);
  const [carpetas, setCarpetas] = useState(caja.carpetas.toString());
  const [inicio, setInicio] = useState(caja.fechaInicio);
  const [fin, setFin] = useState(caja.fechaFin ?? "");
  const [anio, setAnio] = useState(caja.anioDocumentos?.toString() ?? "");
  const [clasificacion, setClasificacion] = useState(caja.clasificacion ?? "INACTIVA");
  const [guardando, setGuardando] = useState(false);
  const [confirmarBorrado, setConfirmarBorrado] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    dialogoRef.current?.showModal();
  }, []);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const carpetasNum = Number(carpetas);
    const anioNum = anio ? Number(anio) : null;
    if (!Number.isInteger(carpetasNum) || carpetasNum < 1) {
      return setError("Las carpetas deben ser un número entero mayor que cero.");
    }
    if (anioNum !== null && (!Number.isInteger(anioNum) || anioNum < 1900)) {
      return setError("El año de los documentos no es válido.");
    }
    if (!inicio) return setError("La fecha de inicio es obligatoria.");
    if (fin && fin < inicio) return setError("La fecha de fin no puede ser antes del inicio.");
    // Quitarle la fecha de fin a una caja la vuelve a dejar en curso, y la
    // jornada de hoy solo sabe trabajar con una caja en curso a la vez.
    if (!fin && otraEnCurso) {
      return setError(`La caja ${otraEnCurso.numero} ya está en curso; termínala antes de reabrir esta.`);
    }
    setGuardando(true);
    try {
      await actualizarCaja(cedula, caja.numero, {
        carpetas: carpetasNum,
        fechaInicio: inicio,
        fechaFin: fin || null,
        estado: fin ? "terminada" : "en_progreso",
        anioDocumentos: anioNum,
        clasificacion,
      });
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
    if (!confirmarBorrado) return setConfirmarBorrado(true);
    setGuardando(true);
    try {
      await eliminarCaja(cedula, caja.numero);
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
      <form onSubmit={guardar}>
        <div className="modal-cuerpo">
          <div>
            <div className="eyebrow">Editar registro</div>
            <h2 id="titulo-edicion">Caja {caja.numero}</h2>
          </div>
          <div className="form-grid">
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
              <input id="ed-inicio" value={inicio} onChange={(e) => setInicio(e.target.value)} type="date" />
            </div>
            <div className="field">
              <label htmlFor="ed-fin">Fecha de fin</label>
              <input id="ed-fin" value={fin} onChange={(e) => setFin(e.target.value)} type="date" />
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
        </div>
        <div className="modal-pie">
          <button
            type="button"
            className={`btn-danger${confirmarBorrado ? " confirmar" : ""}`}
            onClick={borrar}
            disabled={guardando}
          >
            {confirmarBorrado ? "Sí, eliminar caja" : "Eliminar"}
          </button>
          <div className="derecha">
            <button type="button" className="btn-secondary" onClick={onCerrar} disabled={guardando}>
              Cancelar
            </button>
            <button type="submit" className="btn-primary" disabled={guardando}>
              {guardando ? "Guardando…" : "Guardar"}
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
