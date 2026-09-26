import { useState } from "react";
import type { AvanceAnio, Caja, MetasPorAnio } from "@bitacora/core";
import { avancePorAnio } from "@bitacora/core";
import { borrarMeta, guardarMeta, mensajeError } from "../lib/repo";

interface Props {
  cedula: string;
  cajas: Caja[];
  metas: MetasPorAnio;
}

// La app ve de que vigencias son las cajas que he trabajado y, por cada
// una, me pregunta cuantas me asignaron. Si todavia no lo se, la dejo en
// blanco y esa vigencia se queda sin porcentaje hasta que lo anote.
export function AvanceAnios({ cedula, cajas, metas }: Props) {
  const avance = avancePorAnio(cajas, metas);
  if (!avance.length) return null;

  return (
    <section className="card avance" aria-labelledby="avance-titulo">
      <div className="card-head">
        <h2 id="avance-titulo">Avance por vigencia</h2>
        <span className="hint">Según el año de los documentos de cada caja</span>
      </div>
      <div className="avance-lista">
        {avance.map((a) => (
          <FilaAnio key={a.anio} cedula={cedula} avance={a} />
        ))}
      </div>
    </section>
  );
}

function FilaAnio({ cedula, avance }: { cedula: string; avance: AvanceAnio }) {
  const { anio, asignadas, culminadas, enCurso, porcentaje } = avance;
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  const preguntando = asignadas === null || editando;
  const detalleEnCurso = enCurso ? ` · ${enCurso} en curso` : "";

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(valor);
    if (!Number.isInteger(n) || n < 1) return setError("Escribe un número entero mayor que cero.");
    setGuardando(true);
    setError("");
    try {
      await guardarMeta(cedula, anio, n);
      setEditando(false);
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setGuardando(false);
    }
  }

  async function quitar() {
    setGuardando(true);
    setError("");
    try {
      await borrarMeta(cedula, anio);
      setEditando(false);
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="avance-fila">
      <div className="avance-cabeza">
        <span className="avance-anio num">{anio}</span>
        {asignadas !== null && !editando ? (
          <>
            <span className="avance-cifras num">
              {culminadas} de {asignadas} cajas{detalleEnCurso}
            </span>
            <span className="avance-porcentaje num">{porcentaje} %</span>
          </>
        ) : (
          <span className="avance-cifras num">
            {culminadas} {culminadas === 1 ? "culminada" : "culminadas"}{detalleEnCurso}
          </span>
        )}
      </div>

      {asignadas !== null && !editando && (
        <div className="avance-pie">
          <div
            className="barra"
            role="progressbar"
            aria-label={`Avance de la vigencia ${anio}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={porcentaje ?? 0}
          >
            <div className="relleno" style={{ width: `${Math.min(100, porcentaje ?? 0)}%` }} />
          </div>
          <button
            className="btn-text btn-sm"
            onClick={() => { setValor(String(asignadas)); setEditando(true); }}
          >
            Cambiar
          </button>
        </div>
      )}

      {preguntando && (
        <form className="avance-pregunta" onSubmit={guardar}>
          <label htmlFor={`meta-${anio}`}>¿Cuántas cajas de {anio} tienes asignadas?</label>
          <div className="avance-control">
            <input
              id={`meta-${anio}`}
              type="number"
              min={1}
              inputMode="numeric"
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              placeholder="Ej. 13"
            />
            <button className="btn-primary btn-sm" type="submit" disabled={guardando || !valor}>
              {guardando ? "Guardando…" : "Guardar"}
            </button>
            {editando && (
              <>
                <button className="btn-secondary btn-sm" type="button" onClick={() => setEditando(false)} disabled={guardando}>
                  Cancelar
                </button>
                <button className="btn-danger btn-sm" type="button" onClick={quitar} disabled={guardando}>
                  No lo sé
                </button>
              </>
            )}
          </div>
          {!editando && <span className="hint">Si aún no lo sabes, déjalo así: el porcentaje aparece cuando lo anotes.</span>}
          {error && <div className="error-msg">{error}</div>}
        </form>
      )}
    </div>
  );
}
