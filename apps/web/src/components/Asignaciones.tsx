// Pestaña Asignaciones (RyC): planeacion de cajas, metas por monitor y que
// puede editar cada uno en la base.

import { useEffect, useMemo, useState } from "react";
import type { Asignacion, Clasificacion, Cuenta, ExpedienteBase, Meta } from "@bitacora/core";
import { cajasSugeridas, clasificacionDeEstado, leerListaCajas, textoListaCajas } from "@bitacora/core";
import { escucharCuentas } from "../lib/cuentas";
import { escucharBase, escucharVigencias, type Vigencia } from "../lib/base";
import {
  asignarMeta,
  escucharAsignaciones,
  escucharMetasDe,
  escucharPlaneacion,
  guardarAsignacion,
  guardarPlaneacion,
  type Planeacion,
} from "../lib/asignaciones";

const CLASES: { id: Clasificacion; texto: string; estado: string }[] = [
  { id: "INACTIVA", texto: "Inactiva", estado: "INACTIVO" },
  { id: "ACTIVA", texto: "Activa", estado: "ACTIVO" },
];

// RyC decide cuantas cajas deben salir de cada vigencia y clasificacion,
// reparte metas entre los monitores y les asigna que pueden editar en la
// base: cajas de origen, o toda una clasificacion de la vigencia.
export function Asignaciones({ por }: { por: string }) {
  const [vigencias, setVigencias] = useState<Vigencia[]>([]);
  const [vigencia, setVigencia] = useState<number | null>(null);
  const [base, setBase] = useState<ExpedienteBase[] | null>(null);
  const [planeacion, setPlaneacion] = useState<Planeacion[]>([]);
  const [cuentas, setCuentas] = useState<Cuenta[]>([]);
  const [asignaciones, setAsignaciones] = useState<Asignacion[]>([]);
  const [metas, setMetas] = useState<Record<string, Meta[]>>({});

  useEffect(() => escucharVigencias(setVigencias), []);
  useEffect(() => escucharPlaneacion(setPlaneacion), []);
  useEffect(() => escucharCuentas(setCuentas), []);
  useEffect(() => escucharAsignaciones(setAsignaciones), []);
  const actual = vigencia ?? vigencias[0]?.vigencia ?? null;
  useEffect(() => {
    if (actual === null) return;
    setBase(null);
    return escucharBase(actual, setBase);
  }, [actual]);

  const monitores = useMemo(
    () => cuentas.filter((c) => c.activo && (c.acceso === "monitor" || c.acceso === "desarrollador")).sort((a, b) => a.nombre.localeCompare(b.nombre)),
    [cuentas],
  );
  const cedulas = monitores.map((m) => m.cedula).join(",");
  useEffect(() => {
    const paradas = monitores.map((m) => escucharMetasDe(m.cedula, (lista) => setMetas((prev) => ({ ...prev, [m.cedula]: lista }))));
    return () => paradas.forEach((p) => p());
  }, [cedulas]);

  if (actual === null) return <div className="card vacio">Primero importa una vigencia en la pestaña Base.</div>;

  const metaDe = (cedula: string, clase: Clasificacion) =>
    (metas[cedula] ?? []).find((m) => m.anio === actual && m.clasificacion === clase) ?? null;

  return (
    <div className="expedientes">
      <section className="card">
        <div className="card-head">
          <h2>Planeación de cajas</h2>
          <div className="field">
            <label htmlFor="as-vig" className="sr-only">Vigencia</label>
            <select id="as-vig" className="selector-chico" value={actual} onChange={(e) => setVigencia(Number(e.target.value))}>
              {vigencias.map((v) => <option key={v.vigencia} value={v.vigencia}>Vigencia {v.vigencia}</option>)}
            </select>
          </div>
        </div>
        <table className="tabla-historial">
          <thead>
            <tr>
              <th>Clasificación</th>
              <th className="right">Expedientes en la base</th>
              <th className="right">Cajas sugeridas</th>
              <th>Cajas totales</th>
              <th className="right">Metas repartidas</th>
            </tr>
          </thead>
          <tbody>
            {CLASES.map((c) => {
              const expedientes = (base ?? []).filter((e) => clasificacionDeEstado(e.estado) === c.id).length;
              const plan = planeacion.find((p) => p.vigencia === actual && p.clasificacion === c.id);
              const repartidas = monitores.reduce((s, m) => s + (metaDe(m.cedula, c.id)?.cajas ?? 0), 0);
              return (
                <tr key={c.id}>
                  <td data-label="Clasificación"><strong>{actual} · {c.texto}</strong></td>
                  <td data-label="Expedientes" className="right num">{base ? expedientes : "…"}</td>
                  <td data-label="Sugeridas" className="right num">{base ? cajasSugeridas(expedientes) : "…"}</td>
                  <td data-label="Cajas totales">
                    <NumeroGuardable
                      valor={plan?.cajas ?? null}
                      etiqueta={`Cajas totales ${c.texto}`}
                      onGuardar={(n) => guardarPlaneacion({ vigencia: actual, clasificacion: c.id, cajas: n })}
                    />
                  </td>
                  <td data-label="Metas repartidas" className="right num">
                    {repartidas}
                    {plan && repartidas !== plan.cajas && (
                      <span className={`pill ${repartidas > plan.cajas ? "sobran" : "progress"}`} style={{ marginLeft: 6 }}>
                        {repartidas > plan.cajas ? `${repartidas - plan.cajas} de más` : `faltan ${plan.cajas - repartidas}`}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="hint" style={{ margin: "12px 0 0" }}>
          Las cajas sugeridas son los expedientes de esa clasificación entre 28 carpetas por caja; las totales las define RyC.
        </p>
      </section>

      <section className="card tabla-card">
        <div className="card-head">
          <h2>Monitores · vigencia {actual}</h2>
          <span className="hint">La meta que pone RyC el monitor ya no la puede cambiar. En 0 se quita.</span>
        </div>
        <table className="tabla-historial">
          <thead>
            <tr>
              <th>Monitor</th>
              {CLASES.map((c) => <th key={c.id}>Meta {c.texto}</th>)}
              <th>Puede editar</th>
            </tr>
          </thead>
          <tbody>
            {monitores.map((m) => (
              <FilaMonitor
                key={m.uid}
                monitor={m}
                vigencia={actual}
                asignacion={asignaciones.find((a) => a.cedula === m.cedula) ?? null}
                metaDe={(c) => metaDe(m.cedula, c)}
                por={por}
                cajasOrigen={[...new Set((base ?? []).map((e) => e.cajaOrigen))]}
              />
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

// Una fila de la tabla: las metas de un monitor y lo que puede editar.
function FilaMonitor({
  monitor, vigencia, asignacion, metaDe, por, cajasOrigen,
}: {
  monitor: Cuenta;
  vigencia: number;
  asignacion: Asignacion | null;
  metaDe: (c: Clasificacion) => Meta | null;
  por: string;
  cajasOrigen: string[];
}) {
  const a: Asignacion = asignacion ?? { cedula: monitor.cedula, nombre: monitor.nombre, porCaja: {}, porEstado: [] };
  const clave = String(vigencia);
  const [cajasTexto, setCajasTexto] = useState(textoListaCajas(a.porCaja[clave] ?? []));
  const [estado, setEstado] = useState<"" | "guardando" | "ok" | "error">("");
  useEffect(() => setCajasTexto(textoListaCajas(a.porCaja[clave] ?? [])), [asignacion, clave]);

  async function guardar(cambios: Partial<Asignacion>) {
    setEstado("guardando");
    try {
      await guardarAsignacion({ ...a, nombre: monitor.nombre, ...cambios });
      setEstado("ok");
    } catch {
      setEstado("error");
    }
  }

  const cajasLeidas = leerListaCajas(cajasTexto);
  const desconocidas = cajasLeidas.filter((c) => !cajasOrigen.includes(c));

  return (
    <tr>
      <td data-label="Monitor">
        <strong>{monitor.nombre}</strong>
        {monitor.acceso === "desarrollador" && <div className="hint">Desarrollador</div>}
      </td>
      {CLASES.map((c) => {
        const meta = metaDe(c.id);
        return (
          <td key={c.id} data-label={`Meta ${c.texto}`}>
            <NumeroGuardable
              valor={meta?.cajas ?? null}
              etiqueta={`Meta ${c.texto} de ${monitor.nombre}`}
              permiteCero
              onGuardar={(n) => asignarMeta(monitor.cedula, vigencia, c.id, n, por)}
            />
            <div className="hint">{meta ? (meta.asignadaPor ? `Asignada por ${meta.asignadaPor}` : "La puso el monitor") : "Sin meta"}</div>
          </td>
        );
      })}
      <td data-label="Puede editar">
        <div className="acciones">
          {CLASES.map((c) => {
            const id = `${vigencia}-${c.estado}`;
            return (
              <label key={id} className="casilla">
                <input
                  type="checkbox"
                  checked={a.porEstado.includes(id)}
                  onChange={(e) => guardar({ porEstado: e.target.checked ? [...a.porEstado, id] : a.porEstado.filter((x) => x !== id) })}
                />
                Todos los {c.estado === "ACTIVO" ? "activos" : "inactivos"}
              </label>
            );
          })}
        </div>
        <div className="acciones" style={{ marginTop: 6 }}>
          <input
            className="entrada-adicional"
            aria-label={`Cajas de origen de ${monitor.nombre}`}
            placeholder="Cajas de origen: 45-48, 50"
            value={cajasTexto}
            onChange={(e) => { setCajasTexto(e.target.value); setEstado(""); }}
          />
          <button
            className="btn-secondary btn-sm"
            onClick={() => guardar({ porCaja: { ...a.porCaja, [clave]: cajasLeidas } })}
            disabled={estado === "guardando"}
          >
            Guardar cajas
          </button>
        </div>
        {desconocidas.length > 0 && <div className="hint">No existen en {vigencia}: {textoListaCajas(desconocidas)}</div>}
        {estado === "ok" && <div className="hint" style={{ color: "var(--success)" }}>Guardado</div>}
        {estado === "error" && <div className="error-msg">No se pudo guardar.</div>}
      </td>
    </tr>
  );
}

// Un numero que se guarda al salir del campo o con Enter.
function NumeroGuardable({
  valor, etiqueta, onGuardar, permiteCero = false,
}: {
  valor: number | null;
  etiqueta: string;
  onGuardar: (n: number) => Promise<void>;
  permiteCero?: boolean;
}) {
  const [texto, setTexto] = useState(valor?.toString() ?? "");
  const [estado, setEstado] = useState<"" | "ok" | "error">("");
  useEffect(() => setTexto(valor?.toString() ?? ""), [valor]);

  async function guardar() {
    const n = Number(texto || 0);
    if (!Number.isInteger(n) || n < (permiteCero ? 0 : 1) || n === (valor ?? 0)) return;
    try {
      await onGuardar(n);
      setEstado("ok");
    } catch {
      setEstado("error");
    }
  }

  return (
    <span className="numero-guardable">
      <input
        aria-label={etiqueta}
        className="entrada-pin num"
        type="number"
        min={permiteCero ? 0 : 1}
        inputMode="numeric"
        value={texto}
        onChange={(e) => { setTexto(e.target.value); setEstado(""); }}
        onBlur={guardar}
        onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
      />
      {estado === "ok" && <span className="hint" style={{ color: "var(--success)" }}> ✓</span>}
      {estado === "error" && <span className="hint" style={{ color: "var(--danger)" }}> Error</span>}
    </span>
  );
}
