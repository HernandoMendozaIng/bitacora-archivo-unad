import { useState } from "react";
import type { Caja } from "@bitacora/core";
import { formatoCorto } from "@bitacora/core";
import { actualizarCaja, eliminarCaja, mensajeError } from "../lib/repo";

interface Props {
  cedula: string;
  cajas: Caja[];
}

export function Historial({ cedula, cajas }: Props) {
  const [editando, setEditando] = useState<string | null>(null);
  const [error, setError] = useState("");
  const ordenadas = [...cajas].sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio));

  if (!ordenadas.length) {
    return <div className="table-wrap"><div className="hint" style={{ padding: 28, textAlign: "center" }}>Aún no hay cajas registradas.</div></div>;
  }

  return (
    <div className="table-wrap">
      {error && <div className="hint" style={{ color: "var(--danger)", padding: "12px 16px" }}>{error}</div>}
      <table>
        <thead>
          <tr>
            <th>Caja</th>
            <th className="right">Carpetas</th>
            <th>Inicio</th>
            <th>Fin</th>
            <th>Estado</th>
            <th>Año doc.</th>
            <th>Clasificación</th>
            <th className="right">Acciones</th>
          </tr>
        </thead>
        <tbody>
          {ordenadas.map((caja) =>
            editando === caja.numero ? (
              <FilaEdicion
                key={caja.numero}
                cedula={cedula}
                caja={caja}
                otraEnCurso={cajas.find((c) => c.estado === "en_progreso" && c.numero !== caja.numero) ?? null}
                onListo={() => setEditando(null)}
              />
            ) : (
              <tr key={caja.numero}>
                <td className="num">{caja.numero}</td>
                <td className="right num">{caja.carpetas}</td>
                <td className="num">{formatoCorto(caja.fechaInicio)}</td>
                <td className="num">{caja.fechaFin ? formatoCorto(caja.fechaFin) : "—"}</td>
                <td>
                  {caja.estado === "terminada" ? (
                    <span className="pill done"><span className="pill-dot" />terminada</span>
                  ) : (
                    <span className="pill progress"><span className="pill-dot" />en curso</span>
                  )}
                </td>
                <td className="num">{caja.anioDocumentos ?? "—"}</td>
                <td>{caja.clasificacion ?? "—"}</td>
                <td className="right">
                  <div className="row-actions">
                    <button className="icon-btn" onClick={() => setEditando(caja.numero)}>Editar</button>
                    <button
                      className="icon-btn"
                      onClick={() => {
                        if (confirm(`¿Eliminar la caja ${caja.numero}? Esta acción no se puede deshacer.`)) {
                          setError("");
                          eliminarCaja(cedula, caja.numero).catch((e) => setError(mensajeError(e)));
                        }
                      }}
                    >
                      Eliminar
                    </button>
                  </div>
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}

interface PropsEdicion {
  cedula: string;
  caja: Caja;
  otraEnCurso: Caja | null;
  onListo: () => void;
}

function FilaEdicion({ cedula, caja, otraEnCurso, onListo }: PropsEdicion) {
  const [carpetas, setCarpetas] = useState(caja.carpetas.toString());
  const [inicio, setInicio] = useState(caja.fechaInicio);
  const [fin, setFin] = useState(caja.fechaFin ?? "");
  const [anio, setAnio] = useState(caja.anioDocumentos?.toString() ?? "");
  const [clasificacion, setClasificacion] = useState(caja.clasificacion ?? "INACTIVA");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  async function guardar() {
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
      onListo();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <tr>
      <td className="num">{caja.numero}</td>
      <td className="right"><input value={carpetas} onChange={(e) => setCarpetas(e.target.value)} type="number" style={{ width: 80 }} /></td>
      <td><input value={inicio} onChange={(e) => setInicio(e.target.value)} type="date" /></td>
      <td><input value={fin} onChange={(e) => setFin(e.target.value)} type="date" /></td>
      <td>{caja.estado === "terminada" ? "terminada" : "en curso"}</td>
      <td><input value={anio} onChange={(e) => setAnio(e.target.value)} type="number" style={{ width: 80 }} /></td>
      <td>
        <select value={clasificacion} onChange={(e) => setClasificacion(e.target.value)}>
          <option value="ACTIVA">Activa</option>
          <option value="INACTIVA">Inactiva</option>
        </select>
      </td>
      <td className="right">
        <div className="row-actions">
          <button className="icon-btn" onClick={guardar} disabled={guardando}>Guardar</button>
          <button className="icon-btn" onClick={onListo} disabled={guardando}>Cancelar</button>
        </div>
        {error && <div className="hint" style={{ color: "var(--danger)", marginTop: 6, textAlign: "left" }}>{error}</div>}
      </td>
    </tr>
  );
}
