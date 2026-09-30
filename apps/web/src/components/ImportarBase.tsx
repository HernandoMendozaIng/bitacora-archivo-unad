import { useEffect, useRef, useState } from "react";
import type { ExpedienteBase } from "@bitacora/core";
import { SIN_CAJA, alertas, unirRepetidos } from "@bitacora/core";
import { importarBase, type Autor, type ResultadoImportacion } from "../lib/base";
import { leerRegistroDoc } from "../lib/leerRegistroDoc";

interface Props {
  autor: Autor;
  onCerrar: () => void;
}

interface Leido {
  nombreArchivo: string;
  expedientes: ExpedienteBase[];
  catalogo: string[];
  filasExcel: number;
}

// Poblar la base desde el Excel RegistroDoc: toda la vigencia o solo
// algunas cajas de origen. El Excel no se modifica.
export function ImportarBase({ autor, onCerrar }: Props) {
  const dialogoRef = useRef<HTMLDialogElement>(null);
  const [leyendo, setLeyendo] = useState(false);
  const [leido, setLeido] = useState<Leido | null>(null);
  const [vigencia, setVigencia] = useState("");
  const [modo, setModo] = useState<"general" | "cajas">("general");
  const [cajasTexto, setCajasTexto] = useState("");
  const [progreso, setProgreso] = useState<[number, number] | null>(null);
  const [resultado, setResultado] = useState<ResultadoImportacion | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    dialogoRef.current?.showModal();
  }, []);

  async function leer(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    setLeyendo(true);
    setError("");
    setLeido(null);
    setResultado(null);
    try {
      const l = await leerRegistroDoc(archivo);
      setLeido({ nombreArchivo: archivo.name, expedientes: unirRepetidos(l.filas), catalogo: l.catalogo, filasExcel: l.filas.length });
      setVigencia(l.vigencia ? String(l.vigencia) : "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo leer el archivo.");
    } finally {
      setLeyendo(false);
    }
  }

  // "45-48, 50, sin caja" -> {45,46,47,48,50,sin-caja}
  function cajasElegidas(): Set<string> {
    const cajas = new Set<string>();
    for (const parte of cajasTexto.split(/[,;\s]+/).filter(Boolean)) {
      if (/^sin/i.test(parte)) { cajas.add(SIN_CAJA); continue; }
      const m = parte.match(/^(\d+)(?:-(\d+))?$/);
      if (!m) continue;
      for (let c = Number(m[1]); c <= Number(m[2] ?? m[1]); c++) cajas.add(String(c));
    }
    return cajas;
  }

  const seleccion = leido
    ? modo === "general"
      ? leido.expedientes
      : leido.expedientes.filter((e) => cajasElegidas().has(e.cajaOrigen))
    : [];

  async function importar() {
    const v = Number(vigencia);
    if (!Number.isInteger(v) || v < 2000 || v > 2100) return setError("Escribe la vigencia (año) del archivo.");
    if (!seleccion.length) return setError("No hay expedientes para importar con esa selección.");
    setError("");
    setProgreso([0, 1]);
    try {
      setResultado(await importarBase(v, seleccion, leido!.catalogo, autor, (h, t) => setProgreso([h, t])));
    } catch {
      setError("La importación se cortó. Puedes repetirla: lo ya importado no se duplica.");
    } finally {
      setProgreso(null);
    }
  }

  const cajas = leido ? new Set(leido.expedientes.map((e) => e.cajaOrigen)).size : 0;

  return (
    <dialog ref={dialogoRef} className="modal modal-ancho" onClose={onCerrar} aria-labelledby="titulo-importar">
      <div className="modal-cuerpo">
        <div>
          <div className="eyebrow">Base institucional</div>
          <h2 id="titulo-importar">Importar RegistroDoc</h2>
        </div>
        <p className="hint" style={{ margin: 0 }}>
          Elige el Excel de la vigencia. Solo se lee: el archivo no se modifica. Si un expediente ya fue editado en la app,
          se conserva lo de la app.
        </p>
        <input type="file" accept=".xlsx" onChange={leer} disabled={leyendo || progreso !== null} />
        {leyendo && <div className="hint">Leyendo el archivo… (puede tardar unos segundos)</div>}

        {leido && !resultado && (
          <>
            <div className="resumen-importacion num">
              <div><strong>{leido.expedientes.length}</strong> expedientes</div>
              <div><strong>{cajas}</strong> cajas de origen</div>
              <div><strong>{leido.expedientes.filter((e) => e.revisado).length}</strong> revisados (con color)</div>
              <div><strong>{leido.expedientes.filter((e) => alertas(e).length).length}</strong> con alerta</div>
              {leido.filasExcel !== leido.expedientes.length && (
                <div className="ancho"><strong>{leido.filasExcel - leido.expedientes.length}</strong> filas repetidas del Excel se unieron a su expediente</div>
              )}
              <div className="ancho"><strong>{leido.catalogo.length}</strong> tipos documentales en la hoja Listas</div>
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="imp-vig">Vigencia</label>
                <input id="imp-vig" inputMode="numeric" value={vigencia} onChange={(e) => setVigencia(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="imp-modo">Qué importar</label>
                <select id="imp-modo" value={modo} onChange={(e) => setModo(e.target.value as "general" | "cajas")}>
                  <option value="general">Toda la base</option>
                  <option value="cajas">Solo algunas cajas</option>
                </select>
              </div>
            </div>
            {modo === "cajas" && (
              <div className="field">
                <label htmlFor="imp-cajas">Cajas de origen</label>
                <input id="imp-cajas" value={cajasTexto} onChange={(e) => setCajasTexto(e.target.value)} placeholder="Ej.: 45-48, 50, sin caja" />
                <span className="hint">{seleccion.length} expedientes en esas cajas.</span>
              </div>
            )}
          </>
        )}

        {progreso && <div className="hint num">Importando… {progreso[0]} de {progreso[1]} cajas</div>}
        {resultado && (
          <div className="ok-msg">
            Listo: {resultado.agregados} nuevos, {resultado.reemplazados} actualizados desde el Excel
            {resultado.conservados ? ` y ${resultado.conservados} conservados porque ya se habían editado en la app` : ""}, en{" "}
            {resultado.bloques} cajas.
          </div>
        )}
        {error && <div className="error-msg">{error}</div>}
      </div>
      <div className="modal-pie">
        <div className="derecha">
          <button type="button" className="btn-secondary" onClick={onCerrar} disabled={progreso !== null}>
            {resultado ? "Cerrar" : "Cancelar"}
          </button>
          {leido && !resultado && (
            <button type="button" className="btn-primary" onClick={importar} disabled={progreso !== null}>
              Importar {seleccion.length} expedientes
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
