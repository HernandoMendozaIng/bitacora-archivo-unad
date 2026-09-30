// Pestaña Base: la base institucional de expedientes, con filtros, tabla
// por paginas, detalle de cada expediente, importacion y exportacion.

import { useEffect, useMemo, useState } from "react";
import type { Asignacion, CajaPublica, ExpedienteBase, FilaRegistro, MonitorPublico } from "@bitacora/core";
import {
  CAMPOS_REGISTRO,
  SIN_CAJA,
  TEXTO_ALERTA,
  alertas,
  compararDocumento,
  paginasRegistro,
  paraBuscar,
  tipoCorto,
  puedeEditarExpediente,
} from "@bitacora/core";
import { confirmarCajas, escucharBase, escucharCatalogo, escucharVigencias, type Autor, type Vigencia } from "../lib/base";
import { escucharEquipo } from "../lib/repo";
import { DetalleExpediente } from "./DetalleExpediente";
import { ImportarBase } from "./ImportarBase";

interface Props {
  autor: Autor;
  // RyC (y el desarrollador en modo RyC): importa, edita todo y confirma.
  esRyc?: boolean;
  // Monitor: lo que RyC le asigno (edita solo eso). Director: nada.
  asignacion?: Asignacion | null;
  puedeExportar?: boolean;
}

// Columnas que se pueden prender con el filtro: el resto del RegistroDoc.
// Por defecto se ve lo mismo que en Expedientes (documento, apellidos,
// nombres y el documento de cada pagina).
const OPCIONALES = CAMPOS_REGISTRO.filter((c) => !["documento", "nombre", "apellido1", "apellido2"].includes(c.campo));

type Revision = "todos" | "pendientes" | "revisados" | "alerta";
const POR_PAGINA = 50;

// Cada fila sabe de que vigencia es: con "Todas" se ven juntas.
type Fila = ExpedienteBase & { vigencia: number };
const etiquetaCaja = (c: string) => (c === SIN_CAJA ? "Sin caja" : `Caja ${c}`);

// La pantalla de la base. Segun quien la abre:
// - RyC: importa, edita todo, confirma cajas y exporta.
// - Monitor: ve todo y edita solo lo asignado.
// - Director: ve y exporta.
export function BaseExpedientes({ autor, esRyc = false, asignacion = null, puedeExportar = false }: Props) {
  const [vigencias, setVigencias] = useState<Vigencia[] | null>(null);
  const [vigencia, setVigencia] = useState<number | "todas">("todas");
  const [porVigencia, setPorVigencia] = useState<Record<number, ExpedienteBase[]>>({});
  const [catalogo, setCatalogo] = useState<string[]>([]);
  const [monitores, setMonitores] = useState<MonitorPublico[]>([]);
  const [monitorId, setMonitorId] = useState("");
  const [cajaMonitor, setCajaMonitor] = useState("");
  const [caja, setCaja] = useState("");
  const [cajaActual, setCajaActual] = useState("");
  const [soloMios, setSoloMios] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [exportando, setExportando] = useState(false);
  const [aviso, setAviso] = useState("");
  const [estado, setEstado] = useState("");
  const [revision, setRevision] = useState<Revision>("todos");
  const [busqueda, setBusqueda] = useState("");
  const [columnas, setColumnas] = useState<Set<keyof FilaRegistro>>(new Set());
  const [pagina, setPagina] = useState(0);
  const [abierto, setAbierto] = useState<Fila | null>(null);
  const [importando, setImportando] = useState(false);

  useEffect(() => escucharVigencias(setVigencias), []);
  useEffect(() => escucharCatalogo(setCatalogo), []);
  // Monitores del equipo: su color resalta lo que organizaron, y RyC filtra
  // por ellos y por sus cajas.
  useEffect(() => escucharEquipo(setMonitores), []);
  const colores = useMemo(() => new Map(monitores.filter((x) => x.color).map((x) => [x.id, x.color!])), [monitores]);
  const monitor = monitores.find((m) => m.id === monitorId) ?? null;
  // La caja como la nombra el monitor en su bitacora: numero, vigencia y
  // clasificacion. Un expediente esta en ella si la base lo tiene en esa
  // caja y esa clasificacion (y, si se sabe, lo organizo ese monitor).
  const enCajaDe = (e: Fila, c: CajaPublica, m: MonitorPublico) =>
    e.vigencia === c.anioDocumentos && e.caja === c.numero && e.clasificacionCaja === c.clasificacion &&
    (!e.organizadoPor || e.organizadoPor === m.id);
  const claveCajaMonitor = (c: CajaPublica) => `${c.anioDocumentos}|${c.numero}|${c.clasificacion}`;
  const cajasDelMonitor = (monitor?.cajas ?? [])
    .filter((c) => c.anioDocumentos !== null && c.clasificacion && (vigencia === "todas" || c.anioDocumentos === vigencia))
    .sort((a, b) => (b.anioDocumentos ?? 0) - (a.anioDocumentos ?? 0) || Number(a.numero) - Number(b.numero));
  const cajaElegida = cajasDelMonitor.find((c) => claveCajaMonitor(c) === cajaMonitor) ?? null;

  const elegidas = useMemo(
    () => (vigencias ?? []).map((v) => v.vigencia).filter((v) => vigencia === "todas" || v === vigencia),
    [vigencias, vigencia],
  );
  const claveElegidas = elegidas.join(",");
  useEffect(() => {
    const paradas = elegidas.map((v) => escucharBase(v, (lista) => setPorVigencia((prev) => ({ ...prev, [v]: lista }))));
    return () => paradas.forEach((p) => p());
  }, [claveElegidas]);

  const cargado = elegidas.every((v) => porVigencia[v]);
  const expedientes: Fila[] | null = useMemo(
    () => (cargado ? elegidas.flatMap((v) => porVigencia[v].map((e) => ({ ...e, vigencia: v }))) : null),
    [porVigencia, claveElegidas, cargado],
  );
  const variasVigencias = elegidas.length > 1;

  useEffect(() => setPagina(0), [vigencia, caja, cajaActual, estado, revision, busqueda, soloMios, monitorId, cajaMonitor]);
  const editable = (e: Fila) => esRyc || puedeEditarExpediente(asignacion, e.vigencia, e);

  // Opciones de caja: "vigencia|caja", para que con "Todas" no se mezcle la
  // caja 12 de 2021 con la 12 de 2022.
  const opciones = (valor: (e: Fila) => string | null) =>
    [...new Map((expedientes ?? []).filter((e) => valor(e)).map((e) => [`${e.vigencia}|${valor(e)}`, { v: e.vigencia, c: valor(e)! }])).entries()]
      .sort(([, a], [, b]) => b.v - a.v || (a.c === SIN_CAJA ? 1 : b.c === SIN_CAJA ? -1 : Number(a.c) - Number(b.c) || a.c.localeCompare(b.c)))
      .map(([k, { v, c }]) => ({ valor: k, texto: `${variasVigencias ? `${v} · ` : ""}${etiquetaCaja(c)}` }));
  const cajasOrigen = useMemo(() => opciones((e) => e.cajaOrigen), [expedientes]);
  const cajasActuales = useMemo(() => opciones((e) => e.caja), [expedientes]);

  const filtrados = useMemo(() => {
    // Sin tildes ni mayusculas: "alvarez" encuentra a "ÁLVAREZ".
    const q = paraBuscar(busqueda);
    return (expedientes ?? [])
      .filter((e) => !caja || `${e.vigencia}|${e.cajaOrigen}` === caja)
      .filter((e) => !cajaActual || `${e.vigencia}|${e.caja}` === cajaActual)
      .filter((e) => !soloMios || editable(e))
      .filter((e) => !monitor || (cajaElegida
        ? enCajaDe(e, cajaElegida, monitor)
        : e.organizadoPor === monitor.id || monitor.cajas.some((c) => enCajaDe(e, c, monitor))))
      .filter((e) => !estado || e.estado === estado)
      .filter((e) =>
        revision === "todos" ? true : revision === "revisados" ? e.revisado : revision === "pendientes" ? !e.revisado : alertas(e).length > 0,
      )
      .filter((e) => !q || paraBuscar(`${e.documento} ${e.nombre} ${e.apellido1} ${e.apellido2}`).includes(q))
      .sort((a, b) => compararDocumento(a.documento, b.documento) || b.vigencia - a.vigencia);
  }, [expedientes, caja, cajaActual, estado, revision, busqueda, soloMios, asignacion, esRyc, monitor, cajaElegida]);

  // El expediente abierto se refresca con lo que llega de la base (por si
  // otra persona lo cambia mientras esta abierto).
  const abiertoActual = abierto
    ? (expedientes ?? []).find((e) => e.vigencia === abierto.vigencia && e.documento === abierto.documento) ?? abierto
    : null;

  const total = expedientes?.length ?? 0;
  const revisados = (expedientes ?? []).filter((e) => e.revisado).length;
  const conAlerta = (expedientes ?? []).filter((e) => alertas(e).length).length;
  const visibles = filtrados.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA);
  const paginasPorFila = visibles.map((e) => paginasRegistro(e.documentos));
  const numColumnasPagina = Math.max(4, ...paginasPorFila.map((p) => p.length));
  const paginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const extras = OPCIONALES.filter((c) => columnas.has(c.campo));

  const porGrupoVigencia = (lista: Fila[]) => {
    const m = new Map<number, Fila[]>();
    for (const e of lista) m.set(e.vigencia, [...(m.get(e.vigencia) ?? []), e]);
    return [...m.entries()];
  };

  // RyC confirma de una vez las cajas pendientes de lo que esta filtrado
  // (por ejemplo, Caja actual = 12 para toda la caja que armo un monitor).
  const porConfirmar = filtrados.filter((e) => e.caja && alertas(e).includes("caja-por-confirmar"));
  async function confirmarFiltrados() {
    if (!porConfirmar.length) return;
    setConfirmando(true);
    setAviso("");
    try {
      for (const [v, grupo] of porGrupoVigencia(porConfirmar)) await confirmarCajas(v, grupo, autor);
      setAviso(`Se confirmó la caja de ${porConfirmar.length} expedientes.`);
    } catch {
      setAviso("No se pudo confirmar. Revisa tu conexión.");
    } finally {
      setConfirmando(false);
    }
  }

  // El RegistroDoc es por vigencia: con "Todas" sale un archivo por año.
  async function exportar() {
    setExportando(true);
    try {
      const { exportarRegistroDoc } = await import("../lib/exportarRegistroDoc");
      const partes = [
        estado && (estado === "ACTIVO" ? "activos" : "inactivos"),
        caja && `origen-${caja.split("|")[1]}`,
        cajaActual && `caja-${cajaActual.split("|")[1]}`,
      ].filter(Boolean);
      for (const [v, grupo] of porGrupoVigencia(filtrados)) {
        await exportarRegistroDoc(v, grupo, `registrodoc-${v}${partes.length ? `-${partes.join("-")}` : ""}`, colores);
      }
    } catch {
      setAviso("No se pudo generar el Excel.");
    } finally {
      setExportando(false);
    }
  }

  if (vigencias === null) return <div className="card vacio">Cargando…</div>;

  return (
    <div className="expedientes">
      <section className="card">
        <div className="card-head">
          <h2>Base de historias académicas</h2>
          <div className="acciones">
            {puedeExportar && vigencias.length > 0 && (
              <button className="btn-secondary btn-sm" onClick={exportar} disabled={exportando || !filtrados.length}>
                {exportando ? "Generando…" : `Exportar ${filtrados.length} a RegistroDoc`}
              </button>
            )}
            {esRyc && <button className="btn-primary btn-sm" onClick={() => setImportando(true)}>Importar RegistroDoc</button>}
          </div>
        </div>
        {!vigencias.length ? (
          <p className="hint" style={{ margin: 0 }}>
            Aún no se ha importado ninguna vigencia.{esRyc ? " Usa «Importar RegistroDoc» con el Excel del año." : ""}
          </p>
        ) : (
          <>
            <div className="filtros-base">
              <div className="field">
                <label htmlFor="b-vig">Vigencia</label>
                <select id="b-vig" value={vigencia} onChange={(e) => { setVigencia(e.target.value === "todas" ? "todas" : Number(e.target.value)); setCaja(""); setCajaActual(""); }}>
                  <option value="todas">Todas</option>
                  {vigencias.map((v) => <option key={v.vigencia} value={v.vigencia}>{v.vigencia}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="b-caja">Caja de origen</label>
                <select id="b-caja" value={caja} onChange={(e) => setCaja(e.target.value)}>
                  <option value="">Todas</option>
                  {cajasOrigen.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="b-actual">Caja actual</label>
                <select id="b-actual" value={cajaActual} onChange={(e) => setCajaActual(e.target.value)}>
                  <option value="">Todas</option>
                  {cajasActuales.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="b-estado">Estado</label>
                <select id="b-estado" value={estado} onChange={(e) => setEstado(e.target.value)}>
                  <option value="">Todos</option>
                  <option value="ACTIVO">Activo</option>
                  <option value="INACTIVO">Inactivo</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="b-rev">Revisión</label>
                <select id="b-rev" value={revision} onChange={(e) => setRevision(e.target.value as Revision)}>
                  <option value="todos">Todos</option>
                  <option value="pendientes">Pendientes (sin color)</option>
                  <option value="revisados">Revisados (con color)</option>
                  <option value="alerta">Con alerta</option>
                </select>
              </div>
              <div className="field buscar">
                <label htmlFor="b-q">Buscar</label>
                <input id="b-q" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Documento o nombre" />
              </div>
            </div>
            {(esRyc || puedeExportar) && (
              <div className="filtros-monitor">
                <div className="field">
                  <label htmlFor="b-monitor">Monitor</label>
                  <select id="b-monitor" value={monitorId} onChange={(e) => { setMonitorId(e.target.value); setCajaMonitor(""); }}>
                    <option value="">Todos</option>
                    {[...monitores].sort((a, b) => a.nombre.localeCompare(b.nombre)).map((m) => (
                      <option key={m.id} value={m.id}>{m.nombre}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="b-caja-monitor">Caja del monitor</label>
                  <select id="b-caja-monitor" value={cajaMonitor} disabled={!monitor} onChange={(e) => setCajaMonitor(e.target.value)}>
                    <option value="">{monitor ? "Todas sus cajas" : "Elige un monitor"}</option>
                    {cajasDelMonitor.map((c) => (
                      <option key={claveCajaMonitor(c)} value={claveCajaMonitor(c)}>
                        Caja {c.numero} · {c.anioDocumentos} {c.clasificacion === "ACTIVA" ? "Activa" : "Inactiva"}
                        {c.fechaFin ? "" : " (en curso)"}
                      </option>
                    ))}
                  </select>
                </div>
                {monitor && cajaElegida && (
                  <ResumenCaja
                    caja={cajaElegida}
                    monitor={monitor}
                    enBase={filtrados.length}
                    porConfirmar={porConfirmar.length}
                    puedeConfirmar={esRyc}
                    confirmando={confirmando}
                    onConfirmar={confirmarFiltrados}
                  />
                )}
              </div>
            )}
            {!esRyc && asignacion !== null && (
              <label className="casilla" style={{ marginTop: 12 }}>
                <input type="checkbox" checked={soloMios} onChange={(e) => setSoloMios(e.target.checked)} />
                Solo lo que tengo asignado
              </label>
            )}
            <details className="columnas-extra">
              <summary>Columnas del RegistroDoc ({extras.length} de {OPCIONALES.length})</summary>
              <div className="acciones">
                {OPCIONALES.map((c) => (
                  <label key={c.campo} className="casilla">
                    <input
                      type="checkbox"
                      checked={columnas.has(c.campo)}
                      onChange={(e) => {
                        const n = new Set(columnas);
                        if (e.target.checked) n.add(c.campo); else n.delete(c.campo);
                        setColumnas(n);
                      }}
                    />
                    {c.titulo}
                  </label>
                ))}
              </div>
            </details>
            <div className="resumen-base num">
              <span><strong>{total}</strong> expedientes</span>
              <span><span className="muestra-revisado" /> <strong>{revisados}</strong> revisados</span>
              <span><strong>{total - revisados}</strong> pendientes</span>
              {conAlerta > 0 && <span className="con-alerta"><strong>{conAlerta}</strong> con alerta</span>}
            </div>
            {esRyc && porConfirmar.length > 0 && (
              <div className="acciones" style={{ marginTop: 12 }}>
                <button className="btn-secondary btn-sm" onClick={confirmarFiltrados} disabled={confirmando}>
                  {confirmando ? "Confirmando…" : `Confirmar la caja de ${porConfirmar.length} expedientes filtrados`}
                </button>
                <span className="hint">Filtra por «Caja actual» para confirmar una caja completa.</span>
              </div>
            )}
            {aviso && <div className="hint" style={{ marginTop: 8 }}>{aviso}</div>}
          </>
        )}
      </section>

      {vigencias.length > 0 && (
        <section className="card tabla-card">
          <div className="card-head">
            <h2>{filtrados.length} {filtrados.length === 1 ? "expediente" : "expedientes"}</h2>
            {paginas > 1 && (
              <div className="acciones">
                <button className="btn-secondary btn-sm" disabled={pagina === 0} onClick={() => setPagina(pagina - 1)}>← Anterior</button>
                <span className="hint num">Página {pagina + 1} de {paginas}</span>
                <button className="btn-secondary btn-sm" disabled={pagina >= paginas - 1} onClick={() => setPagina(pagina + 1)}>Siguiente →</button>
              </div>
            )}
          </div>
          {expedientes === null ? (
            <div className="vacio">Cargando…</div>
          ) : !filtrados.length ? (
            <div className="vacio">Ningún expediente coincide con los filtros.</div>
          ) : (
            <div className="tabla-desliza">
              <table className="tabla-paginas tabla-base">
                <thead>
                  <tr>
                    <th>Documento</th>
                    {variasVigencias && <th>Vigencia</th>}
                    <th>Caja</th>
                    <th>Apellidos</th>
                    <th>Nombres</th>
                    <th>Alertas</th>
                    {extras.map((c) => <th key={c.campo}>{c.titulo}</th>)}
                    {Array.from({ length: numColumnasPagina }, (_, i) => <th key={i} className="pag">{i + 1}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {visibles.map((e, n) => (
                    <tr
                      key={`${e.vigencia}-${e.documento}`}
                      className={e.revisado ? "revisado" : ""}
                      style={colorFila(e, colores)}
                      onClick={() => setAbierto(e)}
                    >
                      <td className="num"><button className="btn-text btn-sm enlace-fila">{e.documento}</button></td>
                      {variasVigencias && <td className="num">{e.vigencia}</td>}
                      <td className="num">
                        {e.caja ?? "—"}
                        {e.cajaOrigen !== SIN_CAJA && e.caja !== e.cajaOrigen && <div className="hint">origen {e.cajaOrigen}</div>}
                      </td>
                      <td>{`${e.apellido1} ${e.apellido2}`.trim()}</td>
                      <td>{e.nombre}</td>
                      <td>{alertas(e).map((a) => <span key={a} className="pill sobran">{TEXTO_ALERTA[a]}</span>)}</td>
                      {extras.map((c) => <td key={c.campo}>{String(e[c.campo] ?? "")}</td>)}
                      {Array.from({ length: numColumnasPagina }, (_, i) => {
                        const p = paginasPorFila[n][i];
                        // Nombre corto en la tabla; el completo al pasar el mouse.
                        return (
                          <td key={i} className={p?.continua ? "pag continua" : "pag"} title={p?.tipo || undefined}>
                            {p?.tipo ? tipoCorto(p.tipo) : ""}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {abiertoActual && (
        <DetalleExpediente
          vigencia={abiertoActual.vigencia}
          expediente={abiertoActual}
          catalogo={catalogo}
          puedeEditar={editable(abiertoActual)}
          esRyc={esRyc}
          existe={(documento) => (expedientes ?? []).some((e) => e.vigencia === abiertoActual.vigencia && e.documento === documento)}
          autor={autor}
          onCerrar={() => setAbierto(null)}
        />
      )}
      {importando && <ImportarBase autor={autor} onCerrar={() => setImportando(false)} />}
    </div>
  );
}

// Lo que organizo un monitor se resalta con su color; lo revisado sin
// monitor conocido (por ejemplo, lo que ya venia con color en el Excel)
// queda con el amarillo de siempre (clase "revisado").
function colorFila(e: ExpedienteBase, colores: Map<string, string>): React.CSSProperties | undefined {
  const color = e.organizadoPor ? colores.get(e.organizadoPor) : undefined;
  if (!e.revisado || !color) return undefined;
  return { ["--color-fila" as string]: color } as React.CSSProperties;
}

// Como va una caja de un monitor: cuantos de sus expedientes estan en la
// base frente a las carpetas que anoto, y cuantos falta confirmar.
function ResumenCaja({
  caja, monitor, enBase, porConfirmar, puedeConfirmar, confirmando, onConfirmar,
}: {
  caja: CajaPublica;
  monitor: MonitorPublico;
  enBase: number;
  porConfirmar: number;
  puedeConfirmar: boolean;
  confirmando: boolean;
  onConfirmar: () => void;
}) {
  const faltan = caja.carpetas - enBase;
  return (
    <div className="resumen-caja">
      <div>
        <strong>Caja {caja.numero} de {monitor.nombre}</strong>
        <div className="hint num">
          {enBase} de {caja.carpetas} carpetas en la base
          {faltan > 0 ? ` · faltan ${faltan} por enlazar` : faltan < 0 ? ` · ${-faltan} de más` : " · completa"}
          {` · ${porConfirmar ? `${porConfirmar} por confirmar` : "todo confirmado"}`}
        </div>
      </div>
      {puedeConfirmar && porConfirmar > 0 && (
        <button className="btn-primary btn-sm" onClick={onConfirmar} disabled={confirmando}>
          {confirmando ? "Confirmando…" : `Confirmar caja ${caja.numero} completa`}
        </button>
      )}
    </div>
  );
}
