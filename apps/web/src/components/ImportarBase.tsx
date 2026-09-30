// Ventana para importar un Excel RegistroDoc a la base (solo RyC).

import { useEffect, useRef, useState } from "react";
import type { ExpedienteBase } from "@bitacora/core";
import { alertas, conControl, leerListaCajas, unirRepetidos } from "@bitacora/core";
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
  conControl: boolean;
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
      const expedientes = unirRepetidos(l.filas).map((e) => conControl(e, l.control.get(e.documento)));
      setLeido({ nombreArchivo: archivo.name, expedientes, catalogo: l.catalogo, filasExcel: l.filas.length, conControl: l.control.size > 0 });
      setVigencia(l.vigencia ? String(l.vigencia) : "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo leer el archivo.");
    } finally {
      setLeyendo(false);
    }
  }

  const cajasElegidas = () => new Set(leerListaCajas(cajasTexto));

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
          Elige el Excel de la vigencia. Solo se lee: el archivo no se modifica. Nada se duplica: cada expediente se
          busca por documento en toda la vigencia y queda la versión más reciente.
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
              {leido.conControl && (
                <div className="ancho">
                  Archivo exportado por la app: cada expediente se compara con la base y queda la versión más reciente.
                </div>
              )}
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
            {resultado.conservados ? ` y ${resultado.conservados} conservados porque la base tenía una versión igual o más reciente` : ""}, en{" "}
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
