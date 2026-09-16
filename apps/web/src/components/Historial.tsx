import { useState } from "react";
import type { Caja } from "@bitacora/core";
import { formatoCorto } from "@bitacora/core";
import { actualizarCaja, eliminarCaja } from "../lib/repo";

interface Props {
  cedula: string;
  cajas: Caja[];
}

export function Historial({ cedula, cajas }: Props) {
  const [editando, setEditando] = useState<string | null>(null);
  const ordenadas = [...cajas].sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio));

  if (!ordenadas.length) {
    return <div className="table-wrap"><div className="hint" style={{ padding: 28, textAlign: "center" }}>Aún no hay cajas registradas.</div></div>;
  }

  return (
    <div className="table-wrap">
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
              <FilaEdicion key={caja.numero} cedula={cedula} caja={caja} onListo={() => setEditando(null)} />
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
                          eliminarCaja(cedula, caja.numero);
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

function FilaEdicion({ cedula, caja, onListo }: { cedula: string; caja: Caja; onListo: () => void }) {
  const [carpetas, setCarpetas] = useState(caja.carpetas.toString());
  const [inicio, setInicio] = useState(caja.fechaInicio);
  const [fin, setFin] = useState(caja.fechaFin ?? "");
  const [anio, setAnio] = useState(caja.anioDocumentos?.toString() ?? "");
  const [clasificacion, setClasificacion] = useState(caja.clasificacion ?? "INACTIVA");

  async function guardar() {
    await actualizarCaja(cedula, caja.numero, {
      carpetas: parseInt(carpetas, 10),
      fechaInicio: inicio,
      fechaFin: fin || null,
      estado: fin ? "terminada" : "en_progreso",
      anioDocumentos: anio ? parseInt(anio, 10) : null,
      clasificacion,
    });
    onListo();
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
          <button className="icon-btn" onClick={guardar}>Guardar</button>
          <button className="icon-btn" onClick={onListo}>Cancelar</button>
        </div>
      </td>
    </tr>
  );
}
