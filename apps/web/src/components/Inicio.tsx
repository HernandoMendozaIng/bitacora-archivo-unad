// Pestaña Inicio (Director y RyC): cifras clave, mapa de actividad,
// avance por semana, pendientes y una ficha por monitor.

import { useEffect, useMemo, useState } from "react";
import type { Asignacion, Evento, ExpedienteBase, MonitorPublico } from "@bitacora/core";
import {
  alertas,
  avancePorGrupo,
  claveGrupo,
  claveLunes,
  formatoCorto,
  hoyStr,
  nivelesCalor,
  nombreGrupo,
  puedeEditarExpediente,
  rachaDias,
  semanasHasta,
  sumaPorSemana,
  sumarPorDia,
} from "@bitacora/core";
import { escucharEquipo } from "../lib/repo";
import { escucharBase, escucharVigencias, type Vigencia } from "../lib/base";
import { escucharAsignaciones, escucharPlaneacion, type Planeacion } from "../lib/asignaciones";

type Metrica = "carpetas" | "expedientes";
// Carpeta y expediente son lo mismo. Las dos metricas cuentan expedientes,
// desde dos fuentes: la bitacora (al cerrar una caja cuentan todos sus
// expedientes ese dia) y la base (cada expediente que se reviso o corrigio
// ese dia).
const NOMBRE_METRICA: Record<Metrica, string> = {
  carpetas: "Expedientes en cajas cerradas",
  expedientes: "Expedientes actualizados en la base",
};
const AYUDA_METRICA: Record<Metrica, string> = {
  carpetas: "Según la bitácora: cuando un monitor cierra una caja, todos sus expedientes cuentan ese día.",
  expedientes: "Según la base: cada expediente que se revisó, organizó o corrigió ese día.",
};
const SEMANAS_MAPA = 52;
const SEMANAS_BARRAS = 12;
const DIAS = ["L", "", "M", "", "V", "", "D"];

// Color fijo por monitor (orden alfabetico), el mismo en toda la pagina.
const SERIES = 8;

interface Tip {
  x: number;
  y: number;
  texto: string;
}

// Primera pagina del Director y de RyC: como va el archivo y cada monitor.
export function Inicio() {
  const [monitores, setMonitores] = useState<MonitorPublico[] | null>(null);
  const [vigencias, setVigencias] = useState<Vigencia[]>([]);
  const [bases, setBases] = useState<Record<number, ExpedienteBase[]>>({});
  const [planeacion, setPlaneacion] = useState<Planeacion[]>([]);
  const [asignaciones, setAsignaciones] = useState<Asignacion[]>([]);
  const [vigencia, setVigencia] = useState<number | "todas">("todas");
  const [metrica, setMetrica] = useState<Metrica>("carpetas");
  const [quien, setQuien] = useState("");
  const [tip, setTip] = useState<Tip | null>(null);

  useEffect(() => escucharEquipo(setMonitores), []);
  useEffect(() => escucharVigencias(setVigencias), []);
  useEffect(() => escucharPlaneacion(setPlaneacion), []);
  useEffect(() => escucharAsignaciones(setAsignaciones), []);
  const listaVig = vigencias.map((v) => v.vigencia).join(",");
  useEffect(() => {
    const paradas = vigencias.map((v) => escucharBase(v.vigencia, (e) => setBases((b) => ({ ...b, [v.vigencia]: e }))));
    return () => paradas.forEach((p) => p());
  }, [listaVig]);

  const hoy = hoyStr();
  const lunes = claveLunes(hoy);
  const enVig = (anio: number | null) => vigencia === "todas" || anio === vigencia;

  const nombres = useMemo(() => [...(monitores ?? [])].map((m) => m.nombre).sort((a, b) => a.localeCompare(b)), [monitores]);
  // El color que cada monitor eligio en su perfil; si no ha elegido, uno
  // de la paleta segun su orden.
  const colorDe = (nombre: string) =>
    monitores?.find((m) => m.nombre === nombre)?.color ?? `var(--serie-${(Math.max(0, nombres.indexOf(nombre)) % SERIES) + 1})`;

  const base = useMemo(
    () => Object.entries(bases).flatMap(([v, lista]) => (enVig(Number(v)) ? lista.map((e) => ({ ...e, vigencia: Number(v) })) : [])),
    [bases, vigencia],
  );

  const eventos: Record<Metrica, Evento[]> = useMemo(() => {
    const carpetas = (monitores ?? []).flatMap((m) =>
      m.cajas.filter((c) => c.fechaFin && enVig(c.anioDocumentos)).map((c) => ({ fecha: c.fechaFin!, valor: c.carpetas, quien: m.nombre })),
    );
    const expedientes = base
      .filter((e) => e.actualizadoEn && e.actualizadoPor)
      .map((e) => ({ fecha: fechaLocal(e.actualizadoEn!), valor: 1, quien: e.actualizadoPor! }));
    return { carpetas, expedientes };
  }, [monitores, base]);

  if (!monitores) return <div className="card vacio">Cargando…</div>;

  // ---- Cifras clave ----
  const revisados = base.filter((e) => e.revisado).length;
  const conAlerta = base.filter((e) => alertas(e).length).length;
  const cajasBitacora = monitores.flatMap((m) => m.cajas.filter((c) => enVig(c.anioDocumentos)));
  const culminadas = cajasBitacora.filter((c) => c.fechaFin);
  const planeadas = planeacion.filter((p) => enVig(p.vigencia)).reduce((s, p) => s + p.cajas, 0);
  const activosSemana = new Set([...eventos.carpetas, ...eventos.expedientes].filter((e) => e.fecha >= lunes).map((e) => e.quien));
  const pct = (a: number, b: number) => (b ? Math.floor((a / b) * 100) : 0);

  // ---- Avance por vigencia y clasificacion ----
  const grupos = [...vigencias.map((v) => v.vigencia)]
    .filter((v) => enVig(v))
    .sort((a, b) => b - a)
    .flatMap((v) => (["INACTIVA", "ACTIVA"] as const).map((c) => ({ anio: v, clasificacion: c })));

  // ---- Pendiente por caja de origen ----
  const pendientesPorCaja = new Map<string, { etiqueta: string; pendientes: number; total: number }>();
  for (const e of base) {
    const k = `${e.vigencia}-${e.cajaOrigen}`;
    const actual = pendientesPorCaja.get(k) ?? {
      etiqueta: `${vigencia === "todas" ? `${e.vigencia} · ` : ""}${e.cajaOrigen === "sin-caja" ? "Sin caja" : `Caja ${e.cajaOrigen}`}`,
      pendientes: 0,
      total: 0,
    };
    actual.total++;
    if (!e.revisado) actual.pendientes++;
    pendientesPorCaja.set(k, actual);
  }
  const topPendientes = [...pendientesPorCaja.values()].filter((p) => p.pendientes).sort((a, b) => b.pendientes - a.pendientes).slice(0, 8);
  const maxPend = Math.max(1, ...topPendientes.map((p) => p.pendientes));

  const evs = eventos[metrica];
  const evsQuien = quien ? evs.filter((e) => e.quien === quien) : evs;

  return (
    <div className="inicio" onMouseLeave={() => setTip(null)}>
      <div className="inicio-controles">
        <div className="field">
          <label htmlFor="in-vig">Vigencia</label>
          <select id="in-vig" value={vigencia} onChange={(e) => setVigencia(e.target.value === "todas" ? "todas" : Number(e.target.value))}>
            <option value="todas">Todas</option>
            {vigencias.map((v) => <option key={v.vigencia} value={v.vigencia}>{v.vigencia}</option>)}
          </select>
        </div>
        <div className="tabs" role="radiogroup" aria-label="Qué medir">
          {(Object.keys(NOMBRE_METRICA) as Metrica[]).map((m) => (
            <button key={m} role="radio" className="tab" aria-checked={metrica === m} onClick={() => setMetrica(m)}>{NOMBRE_METRICA[m]}</button>
          ))}
        </div>
      </div>

      <div className="stats seis">
        <Cifra titulo="Expedientes revisados" valor={`${pct(revisados, base.length)} %`} sub={`${revisados} de ${base.length}`} />
        <Cifra titulo="Pendientes por revisar" valor={base.length - revisados} sub="sin color en la base" />
        <Cifra titulo="Con alerta" valor={conAlerta} sub="caja, clasificación o documento" alerta={conAlerta > 0} />
        <Cifra titulo="Cajas culminadas" valor={culminadas.length} sub={planeadas ? `de ${planeadas} planeadas (${pct(culminadas.length, planeadas)} %)` : "sin planeación"} />
        <Cifra titulo="Expedientes en cajas cerradas" valor={culminadas.reduce((s, c) => s + c.carpetas, 0)} sub={`${cajasBitacora.length - culminadas.length} ${cajasBitacora.length - culminadas.length === 1 ? "caja" : "cajas"} en curso`} />
        <Cifra titulo="Activos esta semana" valor={`${activosSemana.size} de ${monitores.length}`} sub={`desde el ${formatoCorto(lunes)}`} />
      </div>

      <section className="card">
        <div className="card-head">
          <div>
            <h2>Actividad · {NOMBRE_METRICA[metrica].toLowerCase()}</h2>
            <span className="hint">{AYUDA_METRICA[metrica]}</span>
          </div>
          <div className="field">
            <label htmlFor="in-quien" className="sr-only">Monitor</label>
            <select id="in-quien" className="selector-chico" value={quien} onChange={(e) => setQuien(e.target.value)}>
              <option value="">Todo el equipo</option>
              {nombres.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
        </div>
        <MapaActividad eventos={evsQuien} semanas={SEMANAS_MAPA} hoy={hoy} unidad={metrica} onTip={setTip} />
      </section>

      <div className="inicio-dos">
        <section className="card">
          <div className="card-head"><h2>Por semana · últimas {SEMANAS_BARRAS}</h2></div>
          <BarrasSemanales eventos={evs} hoy={hoy} nombres={nombres} colorDe={colorDe} unidad={metrica} onTip={setTip} />
        </section>
        <section className="card">
          <div className="card-head"><h2>Dónde está lo pendiente</h2><span className="hint">Cajas de origen con más expedientes sin revisar</span></div>
          {!topPendientes.length ? (
            <p className="hint">{base.length ? "No queda nada pendiente." : "Aún no hay base importada."}</p>
          ) : (
            <div className="barras-h">
              {topPendientes.map((p) => (
                <div className="barra-h" key={p.etiqueta}>
                  <span className="k">{p.etiqueta}</span>
                  <span className="pista-h">
                    <span className="relleno-h" style={{ width: `${(p.pendientes / maxPend) * 100}%` }} />
                  </span>
                  <span className="v num">{p.pendientes} <span className="hint">de {p.total}</span></span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {grupos.length > 0 && (
        <section className="card">
          <div className="card-head"><h2>Avance por vigencia y clasificación</h2></div>
          <div className="avance-clasif">
            {grupos.map((g) => {
              const est = g.clasificacion === "ACTIVA" ? "ACTIVO" : "INACTIVO";
              const deGrupo = (bases[g.anio] ?? []).filter((e) => e.estado === est);
              const rev = deGrupo.filter((e) => e.revisado).length;
              const cajasG = monitores.flatMap((m) => m.cajas.filter((c) => c.anioDocumentos === g.anio && c.clasificacion === g.clasificacion && c.fechaFin));
              const plan = planeacion.find((p) => p.vigencia === g.anio && p.clasificacion === g.clasificacion)?.cajas ?? null;
              return (
                <div className="grupo-clasif" key={claveGrupo(g)}>
                  <strong>{nombreGrupo(g)}</strong>
                  <Progreso etiqueta="Expedientes revisados" valor={rev} total={deGrupo.length} />
                  <Progreso etiqueta="Cajas culminadas" valor={cajasG.length} total={plan} sinTotal="sin planeación" />
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section>
        <h2 className="titulo-seccion">Monitores</h2>
        <div className="fichas">
          {[...monitores].sort((a, b) => a.nombre.localeCompare(b.nombre)).map((m) => {
            const asig = asignaciones.find((a) => a.nombre === m.nombre) ?? null;
            const suyos = eventos[metrica].filter((e) => e.quien === m.nombre);
            const term = m.cajas.filter((c) => c.fechaFin && enVig(c.anioDocumentos));
            const enCurso = m.cajas.filter((c) => !c.fechaFin);
            const gestionados = eventos.expedientes.filter((e) => e.quien === m.nombre).length;
            const alertasAsignadas = asig
              ? base.filter((e) => puedeEditarExpediente(asig, e.vigencia, e) && alertas(e).length).length
              : null;
            const todos = [...eventos.carpetas, ...eventos.expedientes].filter((e) => e.quien === m.nombre).map((e) => e.fecha).sort();
            const avance = avancePorGrupo(m.cajas, m.metas).filter((a) => enVig(a.anio));
            return (
              <article className="ficha" key={m.id}>
                <header>
                  <span className="muestra" style={{ background: colorDe(m.nombre) }} />
                  <div>
                    <strong>{m.nombre}</strong>
                    <div className="hint">{m.tipologia}</div>
                  </div>
                </header>
                <MapaActividad eventos={suyos} semanas={12} hoy={hoy} unidad={metrica} onTip={setTip} mini />
                <dl className="ficha-datos num">
                  <div><dt>Cajas</dt><dd>{term.length}</dd></div>
                  <div><dt>Expedientes</dt><dd>{term.reduce((s, c) => s + c.carpetas, 0)}</dd></div>
                  <div><dt>Esta semana</dt><dd>{term.filter((c) => c.fechaFin! >= lunes).length} cajas</dd></div>
                  <div><dt>En la base</dt><dd>{gestionados}</dd></div>
                  <div><dt>Racha</dt><dd>{rachaDias(sumarPorDia([...eventos.carpetas, ...eventos.expedientes].filter((e) => e.quien === m.nombre)), hoy)} días</dd></div>
                  <div><dt>Última actividad</dt><dd>{todos.length ? formatoCorto(todos[todos.length - 1]) : "—"}</dd></div>
                </dl>
                {avance.map((a) => (
                  <Progreso key={claveGrupo(a)} etiqueta={`Meta ${nombreGrupo(a)}`} valor={a.culminadas} total={a.asignadas} sinTotal="sin meta" />
                ))}
                <div className="ficha-pie">
                  {enCurso.length > 0 && <span className="pill progress">En curso: caja {enCurso.map((c) => c.numero).join(", ")}</span>}
                  {alertasAsignadas !== null && alertasAsignadas > 0 && <span className="pill sobran">{alertasAsignadas} alertas en lo asignado</span>}
                  {!asig && <span className="hint">Sin asignaciones</span>}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {tip && <div className="tooltip" style={{ left: tip.x + 12, top: tip.y + 12 }}>{tip.texto}</div>}
    </div>
  );
}

// "13/7": corto para que las semanas no se monten en el eje.
function diaMes(fecha: string) {
  return `${Number(fecha.slice(8))}/${Number(fecha.slice(5, 7))}`;
}

function fechaLocal(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Una de las cifras clave de arriba.
function Cifra({ titulo, valor, sub, alerta = false }: { titulo: string; valor: string | number; sub: string; alerta?: boolean }) {
  return (
    <div className="stat">
      <div className="label">{titulo}</div>
      <div className={`value num${alerta ? " con-alerta" : ""}`}>{valor}</div>
      <div className="sub">{sub}</div>
    </div>
  );
}

// Una barra de avance con su texto ("12 de 13 · 92 %").
function Progreso({ etiqueta, valor, total, sinTotal = "" }: { etiqueta: string; valor: number; total: number | null; sinTotal?: string }) {
  const p = total ? Math.min(100, Math.floor((valor / total) * 100)) : null;
  return (
    <div className="progreso">
      <div className="progreso-cabeza">
        <span>{etiqueta}</span>
        <span className="num">{total ? `${valor} de ${total} · ${p} %` : `${valor} · ${sinTotal}`}</span>
      </div>
      {p !== null && (
        <div className="barra" role="progressbar" aria-label={etiqueta} aria-valuemin={0} aria-valuemax={100} aria-valuenow={p}>
          <div className="relleno" style={{ width: `${p}%` }} />
        </div>
      )}
    </div>
  );
}

const UNIDAD: Record<Metrica, [string, string]> = { carpetas: ["expediente", "expedientes"], expedientes: ["expediente", "expedientes"] };
const cantidad = (n: number, u: Metrica) => `${n} ${n === 1 ? UNIDAD[u][0] : UNIDAD[u][1]}`;

// El mapa tipo GitHub: una columna por semana, una fila por dia (lunes
// arriba), mas oscuro = mas actividad.
function MapaActividad({
  eventos, semanas, hoy, unidad, onTip, mini = false,
}: {
  eventos: Evento[];
  semanas: number;
  hoy: string;
  unidad: Metrica;
  onTip: (t: Tip | null) => void;
  mini?: boolean;
}) {
  const dias = sumarPorDia(eventos);
  const cuadricula = semanasHasta(hoy, semanas);
  const nivel = nivelesCalor(cuadricula.flat().map((f) => dias.get(f) ?? 0));
  const celda = mini ? 9 : 13;
  const gap = mini ? 2 : 3;
  const izq = mini ? 0 : 18;
  const arriba = mini ? 0 : 16;
  const total = cuadricula.flat().reduce((s, f) => s + (dias.get(f) ?? 0), 0);
  const conActividad = cuadricula.flat().filter((f) => (dias.get(f) ?? 0) > 0).length;
  const ancho = izq + semanas * (celda + gap);
  const alto = arriba + 7 * (celda + gap);

  return (
    <div className={mini ? "mapa mini" : "mapa"}>
      <svg
        width="100%"
        viewBox={`0 0 ${ancho} ${alto}`}
        role="img"
        aria-label={`${cantidad(total, unidad)} en ${semanas} semanas, ${conActividad} días con actividad`}
      >
        {!mini && cuadricula.map((s, i) => {
          const primero = s.find((f) => f.endsWith("-01") || (i === 0 && f === s[0]));
          return primero ? (
            <text key={i} x={izq + i * (celda + gap)} y={10} className="mapa-mes">
              {new Date(`${primero}T00:00:00`).toLocaleDateString("es-CO", { month: "short" })}
            </text>
          ) : null;
        })}
        {!mini && DIAS.map((d, i) => d && <text key={i} x={0} y={arriba + i * (celda + gap) + celda - 2} className="mapa-dia">{d}</text>)}
        {cuadricula.map((s, i) =>
          s.map((f, d) => {
            const v = dias.get(f) ?? 0;
            const futuro = f > hoy;
            return (
              <rect
                key={f}
                x={izq + i * (celda + gap)}
                y={arriba + d * (celda + gap)}
                width={celda}
                height={celda}
                rx={2}
                className={futuro ? "calor-futuro" : `calor-${nivel(v)}`}
                onMouseMove={(e) => !futuro && onTip({ x: e.clientX, y: e.clientY, texto: `${cantidad(v, unidad)} · ${formatoCorto(f)}` })}
                onMouseLeave={() => onTip(null)}
              />
            );
          }),
        )}
      </svg>
      {!mini && (
        <div className="mapa-pie">
          <span className="hint num">{cantidad(total, unidad)} · {conActividad} días con actividad en {semanas} semanas</span>
          <span className="leyenda-calor hint">
            Menos {[0, 1, 2, 3, 4].map((n) => <i key={n} className={`calor-${n}`} />)} Más
          </span>
        </div>
      )}
    </div>
  );
}

// Columnas por semana, apiladas por monitor (su color), con el total arriba.
function BarrasSemanales({
  eventos, hoy, nombres, colorDe, unidad, onTip,
}: {
  eventos: Evento[];
  hoy: string;
  nombres: string[];
  colorDe: (n: string) => string;
  unidad: Metrica;
  onTip: (t: Tip | null) => void;
}) {
  const semanas = sumaPorSemana(eventos, SEMANAS_BARRAS, hoy);
  const max = Math.max(1, ...semanas.map((s) => s.total));
  const alto = 150;
  const anchoCol = 22;
  const paso = 34;
  const ancho = SEMANAS_BARRAS * paso;
  const presentes = nombres.filter((n) => semanas.some((s) => s.porQuien[n]));

  return (
    <div className="barras-semana">
      <svg width="100%" viewBox={`0 0 ${ancho} ${alto + 34}`} role="img" aria-label={`${NOMBRE_METRICA[unidad]} por semana`}>
        <line x1={0} x2={ancho} y1={alto + 14} y2={alto + 14} className="eje" />
        {semanas.map((s, i) => {
          let y = alto + 14;
          const x = i * paso + (paso - anchoCol) / 2;
          return (
            <g key={s.lunes}>
              {presentes.map((n) => {
                const v = s.porQuien[n] ?? 0;
                if (!v) return null;
                const h = Math.max(2, (v / max) * alto - 2);
                y -= h + 2;
                return (
                  <rect
                    key={n}
                    x={x}
                    y={y}
                    width={anchoCol}
                    height={h}
                    rx={1}
                    style={{ fill: colorDe(n) }}
                    onMouseMove={(e) => onTip({ x: e.clientX, y: e.clientY, texto: `${n}: ${cantidad(v, unidad)} · semana del ${formatoCorto(s.lunes)}` })}
                    onMouseLeave={() => onTip(null)}
                  />
                );
              })}
              {s.total > 0 && <text x={x + anchoCol / 2} y={y - 4} className="valor-col">{s.total}</text>}
              <text x={x + anchoCol / 2} y={alto + 28} className="eje-texto">{diaMes(s.lunes)}</text>
            </g>
          );
        })}
      </svg>
      {presentes.length > 0 ? (
        <div className="leyenda">
          {presentes.map((n) => (
            <span key={n}><i style={{ background: colorDe(n) }} />{n}</span>
          ))}
        </div>
      ) : (
        <p className="hint">Sin actividad en estas semanas.</p>
      )}
    </div>
  );
}
