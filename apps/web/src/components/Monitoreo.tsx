import { useEffect, useState } from "react";
import type { MonitorPublico } from "@bitacora/core";
import {
  avancePorGrupo,
  claveGrupo,
  formatoCorto,
  gruposTrabajados,
  hoyStr,
  inicioPeriodo,
  nombreGrupo,
  porcentaje,
  type Grupo,
} from "@bitacora/core";
import { escucharEquipo } from "../lib/repo";

// Lo que ven el Director y Registro y Control: cuanto lleva cada monitor
// y el equipo completo. Sale del directorio que cada monitor publica al
// usar la bitacora, asi que un monitor que aun no entra no aparece.
export function Monitoreo() {
  const [monitores, setMonitores] = useState<MonitorPublico[] | null>(null);
  useEffect(() => escucharEquipo(setMonitores), []);

  if (!monitores) return <div className="card vacio">Cargando…</div>;
  if (!monitores.length) {
    return <div className="card vacio">Aún no hay monitores con actividad. Aparecen apenas entran a su bitácora.</div>;
  }

  const hoy = hoyStr();
  const lunes = inicioPeriodo("semanal", hoy);
  const filas = [...monitores]
    .sort((a, b) => a.nombre.localeCompare(b.nombre))
    .map((m) => {
      const terminadas = m.cajas.filter((c) => c.fechaFin);
      const enCurso = m.cajas.filter((c) => !c.fechaFin);
      const fechas = m.cajas.flatMap((c) => [c.fechaInicio, c.fechaFin ?? ""]).filter(Boolean).sort();
      return {
        m,
        culminadas: terminadas.length,
        carpetas: terminadas.reduce((s, c) => s + c.carpetas, 0),
        semana: terminadas.filter((c) => c.fechaFin! >= lunes).length,
        enCurso,
        ultima: fechas[fechas.length - 1] ?? null,
        avance: avancePorGrupo(m.cajas, m.metas),
      };
    });

  // Avance del equipo por vigencia: suma de lo culminado frente a la suma
  // de las metas conocidas de cada monitor en ese grupo.
  const grupos = new Map<string, Grupo>();
  for (const m of monitores) for (const g of gruposTrabajados(m.cajas, m.metas)) grupos.set(claveGrupo(g), g);
  const porGrupo = [...grupos.values()]
    .sort((a, b) => b.anio - a.anio || a.clasificacion.localeCompare(b.clasificacion))
    .map((g) => {
      const avances = filas.map((f) => f.avance.find((a) => claveGrupo(a) === claveGrupo(g))).filter((a) => a !== undefined);
      const conMeta = avances.filter((a) => a.asignadas !== null);
      const asignadas = conMeta.reduce((s, a) => s + a.asignadas!, 0);
      const culminadasMedidas = conMeta.reduce((s, a) => s + a.culminadas, 0);
      return {
        g,
        monitores: avances.length,
        culminadas: avances.reduce((s, a) => s + a.culminadas, 0),
        asignadas,
        porcentaje: porcentaje(culminadasMedidas, asignadas || null),
        sinMeta: avances.length - conMeta.length,
      };
    });

  const total = {
    culminadas: filas.reduce((s, f) => s + f.culminadas, 0),
    carpetas: filas.reduce((s, f) => s + f.carpetas, 0),
    semana: filas.reduce((s, f) => s + f.semana, 0),
    enCurso: filas.reduce((s, f) => s + f.enCurso.length, 0),
  };

  return (
    <div className="monitoreo">
      <div className="stats cuatro">
        <div className="stat"><div className="label">Monitores</div><div className="value num">{filas.length}</div></div>
        <div className="stat"><div className="label">Cajas culminadas</div><div className="value num">{total.culminadas}</div><div className="sub">{total.enCurso} en curso</div></div>
        <div className="stat"><div className="label">Carpetas culminadas</div><div className="value num">{total.carpetas}</div></div>
        <div className="stat"><div className="label">Cajas esta semana</div><div className="value num">{total.semana}</div><div className="sub">desde el {formatoCorto(lunes)}</div></div>
      </div>

      {porGrupo.length > 0 && (
        <section className="card avance">
          <div className="card-head"><h2>Avance del equipo por vigencia</h2></div>
          <div className="avance-lista">
            {porGrupo.map((p) => (
              <div className="avance-fila" key={claveGrupo(p.g)}>
                <div className="avance-cabeza">
                  <span className="avance-anio num">{nombreGrupo(p.g)}</span>
                  <span className="avance-cifras num">
                    {p.culminadas} culminadas{p.asignadas ? ` · meta ${p.asignadas}` : ""} · {p.monitores}{" "}
                    {p.monitores === 1 ? "monitor" : "monitores"}
                    {p.sinMeta ? ` (${p.sinMeta} sin meta)` : ""}
                  </span>
                  {p.porcentaje !== null && <span className="avance-porcentaje num">{p.porcentaje} %</span>}
                </div>
                {p.porcentaje !== null && (
                  <div className="barra" role="progressbar" aria-label={`Avance de ${nombreGrupo(p.g)}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.porcentaje}>
                    <div className="relleno" style={{ width: `${Math.min(100, p.porcentaje)}%` }} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="card tabla-card">
        <div className="card-head"><h2>Por monitor</h2></div>
        <table className="tabla-historial">
          <thead>
            <tr>
              <th>Monitor</th>
              <th className="right">Culminadas</th>
              <th className="right">Carpetas</th>
              <th className="right">Esta semana</th>
              <th>En curso</th>
              <th>Avance</th>
              <th>Última actividad</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.m.id}>
                <td data-label="Monitor">
                  <strong>{f.m.nombre}</strong>
                  <div className="hint">{f.m.tipologia}</div>
                </td>
                <td data-label="Culminadas" className="right num">{f.culminadas}</td>
                <td data-label="Carpetas" className="right num">{f.carpetas}</td>
                <td data-label="Esta semana" className="right num">{f.semana}</td>
                <td data-label="En curso" className="num">{f.enCurso.map((c) => `Caja ${c.numero}`).join(", ") || "—"}</td>
                <td data-label="Avance">
                  {f.avance.length
                    ? f.avance.map((a) => (
                        <div key={claveGrupo(a)} className="num">
                          {nombreGrupo(a)}: {a.culminadas}
                          {a.asignadas !== null ? ` de ${a.asignadas} (${a.porcentaje} %)` : " · sin meta"}
                        </div>
                      ))
                    : "—"}
                </td>
                <td data-label="Última actividad" className="num">{f.ultima ? formatoCorto(f.ultima) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
