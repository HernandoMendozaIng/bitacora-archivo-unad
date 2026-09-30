// Enlace de los expedientes dictados de una caja con la base institucional.

import { useEffect, useMemo, useState } from "react";
import type { Caja, Expediente, ExpedienteBase } from "@bitacora/core";
import { esClasificacion, paraBuscar } from "@bitacora/core";
import { corregirDocumento, escucharBase, guardarExpedienteBase, type Autor } from "../lib/base";

interface Props {
  caja: Caja;
  dictados: Expediente[];
  autor: Autor;
}

// Enlaza los expedientes dictados de una caja con la base institucional:
// en la base manda lo que ya estaba (documentos, fechas); solo se anota la
// caja donde quedo, su clasificacion y que ya fue revisado. Si el numero
// dictado no aparece, se busca por nombre y se corrige en la base con su
// motivo.
export function EnlaceBase({ caja, dictados, autor }: Props) {
  const vigencia = caja.anioDocumentos;
  const [base, setBase] = useState<ExpedienteBase[] | null>(null);
  const [enlazando, setEnlazando] = useState(false);
  const [aviso, setAviso] = useState("");
  const [buscando, setBuscando] = useState<Expediente | null>(null);

  useEffect(() => {
    if (!vigencia) return;
    return escucharBase(vigencia, setBase);
  }, [vigencia]);

  const porDocumento = useMemo(() => new Map((base ?? []).map((e) => [e.documento, e])), [base]);
  if (!vigencia) return null;
  if (base === null) return <div className="hint">Buscando en la base de {vigencia}…</div>;
  if (!base.length) return <div className="hint">La base de {vigencia} aún no está importada.</div>;

  const clasificacion = esClasificacion(caja.clasificacion) ? caja.clasificacion : null;
  const estadoDe = (d: Expediente) => {
    const b = porDocumento.get(d.documento);
    if (!b) return "falta" as const;
    return b.caja === caja.numero && b.revisado && b.clasificacionCaja === clasificacion ? ("enlazado" as const) : ("pendiente" as const);
  };
  const pendientes = dictados.filter((d) => estadoDe(d) === "pendiente");
  const faltan = dictados.filter((d) => estadoDe(d) === "falta");
  const enlazados = dictados.length - pendientes.length - faltan.length;

  async function enlazar() {
    setEnlazando(true);
    setAviso("");
    let hechos = 0;
    try {
      for (const d of pendientes) {
        const b = porDocumento.get(d.documento)!;
        await guardarExpedienteBase(
          vigencia!,
          b,
          { ...b, caja: caja.numero, revisado: true, clasificacionCaja: clasificacion, cajaConfirmada: Boolean(b.cajaConfirmada) && b.caja === caja.numero },
          autor,
          `Enlazado desde Expedientes (caja ${caja.numero})`,
        );
        hechos++;
      }
      setAviso(`Se enlazaron ${hechos} expedientes con la base.`);
    } catch {
      setAviso(`Se enlazaron ${hechos}; el resto falló. Revisa tu conexión e intenta de nuevo.`);
    } finally {
      setEnlazando(false);
    }
  }

  return (
    <div className="enlace-base">
      <div className="acciones">
        <strong>Base {vigencia}:</strong>
        <span className="pill done">{enlazados} enlazados</span>
        {pendientes.length > 0 && <span className="pill progress">{pendientes.length} por enlazar</span>}
        {faltan.length > 0 && <span className="pill sobran">{faltan.length} no están en la base</span>}
        {pendientes.length > 0 && (
          <button className="btn-primary btn-sm" onClick={enlazar} disabled={enlazando}>
            {enlazando ? "Enlazando…" : `Enlazar ${pendientes.length} con la base`}
          </button>
        )}
      </div>
      <span className="hint">
        En la base se anota la caja {caja.numero}, su clasificación y que quedó revisado; los documentos de la base no cambian.
        La caja queda por confirmar hasta que Registro y Control la revise.
      </span>
      {aviso && <div className="hint">{aviso}</div>}
      {faltan.length > 0 && (
        <ul className="faltan-base">
          {faltan.map((d) => (
            <li key={d.id}>
              <span className="num">{d.documento}</span> · {d.apellidos} {d.nombres}
              <button className="btn-text btn-sm" onClick={() => setBuscando(d)}>Buscar en la base y corregir</button>
            </li>
          ))}
        </ul>
      )}
      {buscando && (
        <BuscarYCorregir
          vigencia={vigencia}
          dictado={buscando}
          base={base}
          autor={autor}
          onCerrar={() => setBuscando(null)}
        />
      )}
    </div>
  );
}

// Cuando un documento dictado no aparece en la base: buscar el expediente
// por nombre y corregir su numero.
function BuscarYCorregir({
  vigencia, dictado, base, autor, onCerrar,
}: {
  vigencia: number;
  dictado: Expediente;
  base: ExpedienteBase[];
  autor: Autor;
  onCerrar: () => void;
}) {
  const [q, setQ] = useState(dictado.apellidos.split(" ")[0] ?? "");
  const [motivo, setMotivo] = useState("Mal escrito en la base");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const norm = paraBuscar;
  const resultados = q.trim().length < 3
    ? []
    : base.filter((e) => norm(`${e.apellido1} ${e.apellido2} ${e.nombre} ${e.documento}`).includes(norm(q.trim()))).slice(0, 12);

  async function elegir(e: ExpedienteBase) {
    setGuardando(true);
    setError("");
    try {
      await corregirDocumento(vigencia, e, dictado.documento, `${motivo} (el expediente físico dice ${dictado.documento})`, autor);
      onCerrar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo corregir.");
      setGuardando(false);
    }
  }

  return (
    <div className="alerta-duplicado">
      <strong>
        {dictado.documento} · {dictado.apellidos} {dictado.nombres} no aparece en la base de {vigencia}
      </strong>
      <span>Busca el expediente por apellido o nombre. Al elegirlo, su número en la base se corrige a {dictado.documento}.</span>
      <div className="acciones">
        <input className="entrada-adicional" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Apellido, nombre o parte del número" aria-label="Buscar en la base" />
        <select className="selector-chico" value={motivo} onChange={(e) => setMotivo(e.target.value)} aria-label="Motivo">
          <option>Mal escrito en la base</option>
          <option>Mal ingresado al registrarlo</option>
        </select>
        <button className="btn-secondary btn-sm" onClick={onCerrar} disabled={guardando}>Cancelar</button>
      </div>
      {resultados.length > 0 && (
        <ul className="faltan-base">
          {resultados.map((e) => (
            <li key={e.documento}>
              <span className="num">{e.documento}</span> · {e.apellido1} {e.apellido2} {e.nombre} · caja de origen {e.cajaOrigen}
              <button className="btn-text btn-sm" onClick={() => elegir(e)} disabled={guardando}>Es este: corregir</button>
            </li>
          ))}
        </ul>
      )}
      {q.trim().length >= 3 && !resultados.length && <span className="hint">Nada con «{q}».</span>}
      {error && <div className="error-msg">{error}</div>}
    </div>
  );
}
