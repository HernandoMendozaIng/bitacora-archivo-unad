import { useState } from "react";
import { mensajeError } from "../lib/repo";

export interface ValoresCaja {
  numero: string;
  carpetas: number;
  anioDocumentos: number | null;
  clasificacion: string;
}

interface Props {
  valoresIniciales?: Partial<ValoresCaja>;
  numeroOpcional?: boolean;
  textoBoton: string;
  onEnviar: (valores: ValoresCaja) => Promise<void>;
  onCancelar?: () => void;
}

// Uso el mismo formulario para "abrir caja nueva" y para "¿empezaste otra
// hoy?" al cerrar una -son los mismos cuatro campos, y repetirlo en los dos
// lugares solo invitaba a que un dia arreglara uno y se me olvidara el otro.
export function CajaForm({ valoresIniciales, numeroOpcional, textoBoton, onEnviar, onCancelar }: Props) {
  const [numero, setNumero] = useState(valoresIniciales?.numero ?? "");
  const [carpetas, setCarpetas] = useState(valoresIniciales?.carpetas?.toString() ?? "");
  const [anio, setAnio] = useState(valoresIniciales?.anioDocumentos?.toString() ?? "");
  const [clasificacion, setClasificacion] = useState(valoresIniciales?.clasificacion ?? "INACTIVA");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (enviando) return;
    setError("");
    const numeroLimpio = numero.trim();
    let valores: ValoresCaja;
    if (numeroOpcional && !numeroLimpio) {
      valores = { numero: "", carpetas: 0, anioDocumentos: null, clasificacion };
    } else {
      const carpetasNum = Number(carpetas);
      const anioNum = anio ? Number(anio) : null;
      if (!numeroLimpio) return setError("Escribe el número de la caja.");
      if (!Number.isInteger(carpetasNum) || carpetasNum < 1) {
        return setError("Las carpetas deben ser un número entero mayor que cero.");
      }
      if (anioNum !== null && (!Number.isInteger(anioNum) || anioNum < 1900)) {
        return setError("El año de los documentos no es válido.");
      }
      valores = { numero: numeroLimpio, carpetas: carpetasNum, anioDocumentos: anioNum, clasificacion };
    }
    setEnviando(true);
    try {
      await onEnviar(valores);
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form className="field-row" style={{ flexDirection: "column" }} onSubmit={enviar}>
      <div className="field-row">
        <div className="field">
          <label>Número de caja{numeroOpcional ? " (opcional)" : ""}</label>
          <input value={numero} onChange={(e) => setNumero(e.target.value)} type="number" min={1} />
        </div>
        <div className="field">
          <label>Carpetas</label>
          <input value={carpetas} onChange={(e) => setCarpetas(e.target.value)} type="number" min={1} />
        </div>
      </div>
      <div className="field-row">
        <div className="field">
          <label>Año de los documentos</label>
          <input value={anio} onChange={(e) => setAnio(e.target.value)} type="number" min={1900} />
        </div>
        <div className="field">
          <label>Clasificación</label>
          <select value={clasificacion} onChange={(e) => setClasificacion(e.target.value)}>
            <option value="ACTIVA">Activa</option>
            <option value="INACTIVA">Inactiva</option>
          </select>
        </div>
      </div>
      {error && <div className="hint" style={{ color: "var(--danger)" }}>{error}</div>}
      <div className="field-row">
        <button className="btn-primary" type="submit" disabled={enviando}>
          {enviando ? "Guardando…" : textoBoton}
        </button>
        {onCancelar && (
          <button className="btn-secondary" type="button" onClick={onCancelar} disabled={enviando}>Cancelar</button>
        )}
      </div>
    </form>
  );
}
