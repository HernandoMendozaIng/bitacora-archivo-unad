import { useEffect, useMemo, useState } from "react";
import type { ExpedienteBase, FilaRegistro } from "@bitacora/core";
import { CAMPOS_REGISTRO, SIN_CAJA, TEXTO_ALERTA, alertas, compararDocumento, paginasRegistro } from "@bitacora/core";
import { escucharBase, escucharCatalogo, escucharVigencias, type Autor, type Vigencia } from "../lib/base";
import { DetalleExpediente } from "./DetalleExpediente";
import { ImportarBase } from "./ImportarBase";

interface Props {
  autor: Autor;
  puedeEditar: boolean;
  puedeImportar: boolean;
}

// Columnas que se pueden prender con el filtro: el resto del RegistroDoc.
// Por defecto se ve lo mismo que en Expedientes (documento, apellidos,
// nombres y el documento de cada pagina).
const OPCIONALES = CAMPOS_REGISTRO.filter((c) => !["documento", "nombre", "apellido1", "apellido2"].includes(c.campo));

type Revision = "todos" | "pendientes" | "revisados" | "alerta";
const POR_PAGINA = 100;

export function BaseExpedientes({ autor, puedeEditar, puedeImportar }: Props) {
  const [vigencias, setVigencias] = useState<Vigencia[] | null>(null);
  const [vigencia, setVigencia] = useState<number | null>(null);
  const [expedientes, setExpedientes] = useState<ExpedienteBase[] | null>(null);
  const [catalogo, setCatalogo] = useState<string[]>([]);
  const [caja, setCaja] = useState("");
  const [estado, setEstado] = useState("");
  const [revision, setRevision] = useState<Revision>("todos");
  const [busqueda, setBusqueda] = useState("");
  const [columnas, setColumnas] = useState<Set<keyof FilaRegistro>>(new Set());
  const [pagina, setPagina] = useState(0);
  const [abierto, setAbierto] = useState<ExpedienteBase | null>(null);
  const [importando, setImportando] = useState(false);

  useEffect(() => escucharVigencias(setVigencias), []);
  useEffect(() => escucharCatalogo(setCatalogo), []);
  const actual = vigencia ?? vigencias?.[0]?.vigencia ?? null;
  useEffect(() => {
    if (actual === null) return;
    setExpedientes(null);
    return escucharBase(actual, setExpedientes);
  }, [actual]);
  useEffect(() => setPagina(0), [actual, caja, estado, revision, busqueda]);

  const cajasOrigen = useMemo(
    () => [...new Set((expedientes ?? []).map((e) => e.cajaOrigen))].sort((a, b) => (a === SIN_CAJA ? 1 : b === SIN_CAJA ? -1 : Number(a) - Number(b))),
    [expedientes],
  );

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return (expedientes ?? [])
      .filter((e) => !caja || e.cajaOrigen === caja)
      .filter((e) => !estado || e.estado === estado)
      .filter((e) =>
        revision === "todos" ? true : revision === "revisados" ? e.revisado : revision === "pendientes" ? !e.revisado : alertas(e).length > 0,
      )
      .filter((e) => !q || `${e.documento} ${e.nombre} ${e.apellido1} ${e.apellido2}`.toLowerCase().includes(q))
      .sort((a, b) => compararDocumento(a.documento, b.documento));
  }, [expedientes, caja, estado, revision, busqueda]);

  // El expediente abierto se refresca con lo que llega de la base (por si
  // otra persona lo cambia mientras esta abierto).
  const abiertoActual = abierto ? (expedientes ?? []).find((e) => e.documento === abierto.documento) ?? abierto : null;

  const total = expedientes?.length ?? 0;
  const revisados = (expedientes ?? []).filter((e) => e.revisado).length;
  const conAlerta = (expedientes ?? []).filter((e) => alertas(e).length).length;
  const visibles = filtrados.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA);
  const paginasPorFila = visibles.map((e) => paginasRegistro(e.documentos));
  const numColumnasPagina = Math.max(4, ...paginasPorFila.map((p) => p.length));
  const paginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const extras = OPCIONALES.filter((c) => columnas.has(c.campo));

  if (vigencias === null) return <div className="card vacio">Cargando…</div>;

  return (
    <div className="expedientes">
      <section className="card">
        <div className="card-head">
          <h2>Base de historias académicas</h2>
          {puedeImportar && (
            <button className="btn-primary btn-sm" onClick={() => setImportando(true)}>Importar RegistroDoc</button>
          )}
        </div>
        {!vigencias.length ? (
          <p className="hint" style={{ margin: 0 }}>
            Aún no se ha importado ninguna vigencia.{puedeImportar ? " Usa «Importar RegistroDoc» con el Excel del año." : ""}
          </p>
        ) : (
          <>
            <div className="filtros-base">
              <div className="field">
                <label htmlFor="b-vig">Vigencia</label>
                <select id="b-vig" value={actual ?? ""} onChange={(e) => setVigencia(Number(e.target.value))}>
                  {vigencias.map((v) => <option key={v.vigencia} value={v.vigencia}>{v.vigencia}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="b-caja">Caja de origen</label>
                <select id="b-caja" value={caja} onChange={(e) => setCaja(e.target.value)}>
                  <option value="">Todas</option>
                  {cajasOrigen.map((c) => <option key={c} value={c}>{c === SIN_CAJA ? "Sin caja" : `Caja ${c}`}</option>)}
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
                    <th>Apellidos</th>
                    <th>Nombres</th>
                    <th>Alertas</th>
                    {extras.map((c) => <th key={c.campo}>{c.titulo}</th>)}
                    {Array.from({ length: numColumnasPagina }, (_, i) => <th key={i} className="pag">{i + 1}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {visibles.map((e, n) => (
                    <tr key={e.documento} className={e.revisado ? "revisado" : ""} onClick={() => setAbierto(e)}>
                      <td className="num"><button className="btn-text btn-sm enlace-fila">{e.documento}</button></td>
                      <td>{`${e.apellido1} ${e.apellido2}`.trim()}</td>
                      <td>{e.nombre}</td>
                      <td>{alertas(e).map((a) => <span key={a} className="pill sobran">{TEXTO_ALERTA[a]}</span>)}</td>
                      {extras.map((c) => <td key={c.campo}>{String(e[c.campo] ?? "")}</td>)}
                      {Array.from({ length: numColumnasPagina }, (_, i) => {
                        const p = paginasPorFila[n][i];
                        return <td key={i} className={p?.continua ? "pag continua" : "pag"}>{p?.tipo ?? ""}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {abiertoActual && actual !== null && (
        <DetalleExpediente
          vigencia={actual}
          expediente={abiertoActual}
          catalogo={catalogo}
          puedeEditar={puedeEditar}
          autor={autor}
          onCerrar={() => setAbierto(null)}
        />
      )}
      {importando && <ImportarBase autor={autor} onCerrar={() => setImportando(false)} />}
    </div>
  );
}
