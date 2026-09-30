// Tarjeta "Avance por vigencia" del tablero del monitor.

import { useState } from "react";
import type { AvanceGrupo, Caja, Clasificacion, Meta } from "@bitacora/core";
import { avancePorGrupo, claveGrupo, nombreGrupo } from "@bitacora/core";
import { borrarMeta, guardarMeta, mensajeError } from "../lib/repo";
import type { useEquipo } from "../lib/useEquipo";

interface Props {
  cedula: string;
  cajas: Caja[];
  metas: Meta[];
  equipo: ReturnType<typeof useEquipo>;
}

// La app ve de que vigencia y clasificacion son las cajas que he trabajado
// y, por cada grupo, me pregunta cuantas me asignaron. Si todavia no lo se,
// lo dejo en blanco y ese grupo se queda sin porcentaje hasta que lo anote.
// Debajo de cada grupo aparecen los compañeros que trabajan lo mismo.
export function AvanceGrupos({ cedula, cajas, metas, equipo }: Props) {
  const [agregando, setAgregando] = useState(false);
  const avance = avancePorGrupo(cajas, metas);
  const sinClasificar = metas.filter((m) => m.clasificacion === null);
  if (!avance.length && !sinClasificar.length) return null;

  return (
    <section className="card avance" aria-labelledby="avance-titulo">
      <div className="card-head">
        <h2 id="avance-titulo">Avance por vigencia</h2>
        <button className="btn-text btn-sm" onClick={() => setAgregando((a) => !a)}>
          {agregando ? "Cerrar" : "Agregar meta"}
        </button>
      </div>
      <div className="avance-lista">
        {agregando && <NuevaMeta cedula={cedula} onListo={() => setAgregando(false)} />}
        {sinClasificar.map((m) => (
          <ClasificarMeta key={m.anio} cedula={cedula} meta={m} />
        ))}
        {avance.map((a) => {
          const grupo = equipo.grupos.find((g) => claveGrupo(g) === claveGrupo(a));
          const companeros = (grupo?.miembros ?? [])
            .filter((m) => m.id !== equipo.yo?.id)
            .map((m) => ({ nombre: m.nombre, avance: avancePorGrupo(m.cajas, m.metas, [a])[0] }));
          const asignadaPor = metas.find((m) => m.anio === a.anio && m.clasificacion === a.clasificacion)?.asignadaPor ?? null;
          return <FilaGrupo key={claveGrupo(a)} cedula={cedula} avance={a} companeros={companeros} asignadaPor={asignadaPor} />;
        })}
      </div>
    </section>
  );
}

function useGuardado() {
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  async function ejecutar(accion: () => Promise<void>) {
    setGuardando(true);
    setError("");
    try {
      await accion();
      return true;
    } catch (err) {
      setError(mensajeError(err));
      return false;
    } finally {
      setGuardando(false);
    }
  }
  return { guardando, error, setError, ejecutar };
}

function textoClase(c: Clasificacion, plural = true) {
  return c === "ACTIVA" ? (plural ? "activas" : "activa") : plural ? "inactivas" : "inactiva";
}

interface Companero {
  nombre: string;
  avance: AvanceGrupo;
}

// Un grupo (año + clasificacion): su barra de avance, su meta y los compañeros.
function FilaGrupo({
  cedula, avance, companeros, asignadaPor,
}: {
  cedula: string;
  avance: AvanceGrupo;
  companeros: Companero[];
  asignadaPor: string | null;
}) {
  const { anio, clasificacion, asignadas, culminadas, enCurso, porcentaje } = avance;
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState("");
  const { guardando, error, setError, ejecutar } = useGuardado();

  const preguntando = asignadas === null || editando;
  const detalleEnCurso = enCurso ? ` · ${enCurso} en curso` : "";
  const id = `meta-${anio}-${clasificacion}`;

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(valor);
    if (!Number.isInteger(n) || n < 1) return setError("Escribe un número entero mayor que cero.");
    if (await ejecutar(() => guardarMeta(cedula, { anio, clasificacion, cajas: n }))) setEditando(false);
  }

  async function quitar() {
    if (await ejecutar(() => borrarMeta(cedula, { anio, clasificacion, cajas: 0 }))) setEditando(false);
  }

  return (
    <div className="avance-fila">
      <div className="avance-cabeza">
        <span className="avance-anio num">{nombreGrupo(avance)}</span>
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
            aria-label={`Avance de ${nombreGrupo(avance)}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={porcentaje ?? 0}
          >
            <div className="relleno" style={{ width: `${Math.min(100, porcentaje ?? 0)}%` }} />
          </div>
          {asignadaPor ? (
            <span className="hint">Asignada por {asignadaPor}</span>
          ) : (
            <button
              className="btn-text btn-sm"
              onClick={() => { setValor(String(asignadas)); setEditando(true); }}
            >
              Cambiar
            </button>
          )}
        </div>
      )}

      {preguntando && (
        <form className="avance-pregunta" onSubmit={guardar}>
          <label htmlFor={id}>¿Cuántas cajas de {anio} {textoClase(clasificacion)} tienes asignadas?</label>
          <div className="avance-control">
            <input
              id={id}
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

      {companeros.length > 0 && (
        <div className="avance-equipo">
          <span className="k">Vinculado con</span>
          {companeros.map((c) => (
            <span key={c.nombre} className="companero num">
              {c.nombre}
              <span className="dato">
                {c.avance.asignadas !== null
                  ? ` · ${c.avance.culminadas} de ${c.avance.asignadas} (${c.avance.porcentaje} %)`
                  : ` · ${c.avance.culminadas} ${c.avance.culminadas === 1 ? "culminada" : "culminadas"}, sin meta`}
              </span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// Las metas que guarde antes de separar por clasificacion: solo falta
// decir si esas cajas son activas o inactivas.
function ClasificarMeta({ cedula, meta }: { cedula: string; meta: Meta }) {
  const { guardando, error, ejecutar } = useGuardado();
  const clasificar = (clasificacion: Clasificacion) =>
    ejecutar(() => guardarMeta(cedula, { ...meta, clasificacion }, meta));

  return (
    <div className="avance-fila">
      <div className="avance-pregunta">
        <span className="titulo-pregunta">
          Tu meta de {meta.anio} ({meta.cajas} cajas) no dice la clasificación. ¿Son activas o inactivas?
        </span>
        <div className="avance-control">
          <button className="btn-primary btn-sm" onClick={() => clasificar("ACTIVA")} disabled={guardando}>Activas</button>
          <button className="btn-primary btn-sm" onClick={() => clasificar("INACTIVA")} disabled={guardando}>Inactivas</button>
        </div>
        {error && <div className="error-msg">{error}</div>}
      </div>
    </div>
  );
}

// Para anotar una meta antes de abrir la primera caja de ese grupo, o una
// segunda meta del mismo año con la otra clasificacion.
function NuevaMeta({ cedula, onListo }: { cedula: string; onListo: () => void }) {
  const [anio, setAnio] = useState("");
  const [clasificacion, setClasificacion] = useState<Clasificacion>("INACTIVA");
  const [cajas, setCajas] = useState("");
  const { guardando, error, setError, ejecutar } = useGuardado();

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const anioNum = Number(anio);
    const cajasNum = Number(cajas);
    if (!Number.isInteger(anioNum) || anioNum < 1900) return setError("El año no es válido.");
    if (!Number.isInteger(cajasNum) || cajasNum < 1) return setError("Las cajas deben ser un número entero mayor que cero.");
    if (await ejecutar(() => guardarMeta(cedula, { anio: anioNum, clasificacion, cajas: cajasNum }))) onListo();
  }

  return (
    <div className="avance-fila">
      <form className="avance-pregunta" onSubmit={guardar}>
        <span className="titulo-pregunta">Nueva meta</span>
        <div className="avance-control">
          <input aria-label="Año de los documentos" type="number" min={1900} inputMode="numeric" placeholder="Año" value={anio} onChange={(e) => setAnio(e.target.value)} />
          <select aria-label="Clasificación" value={clasificacion} onChange={(e) => setClasificacion(e.target.value as Clasificacion)}>
            <option value="INACTIVA">Inactivas</option>
            <option value="ACTIVA">Activas</option>
          </select>
          <input aria-label="Cajas asignadas" type="number" min={1} inputMode="numeric" placeholder="Cajas" value={cajas} onChange={(e) => setCajas(e.target.value)} />
          <button className="btn-primary btn-sm" type="submit" disabled={guardando}>
            {guardando ? "Guardando…" : "Guardar"}
          </button>
        </div>
        {error && <div className="error-msg">{error}</div>}
      </form>
    </div>
  );
}
