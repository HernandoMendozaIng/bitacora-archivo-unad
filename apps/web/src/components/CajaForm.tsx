// Formulario para abrir una caja (se usa al empezar el dia y al cerrar una
// caja y abrir la siguiente).

import { useState } from "react";
import type { MonitorPublico } from "@bitacora/core";
import { listaNatural, nombreGrupo, posiblesDuplicados } from "@bitacora/core";
import { mensajeError } from "../lib/repo";

// Lo que se llena al abrir una caja.
export interface ValoresCaja {
  numero: string;
  carpetas: number;
  anioDocumentos: number | null;
  clasificacion: string;
  compartidaCon: string | null;
}

interface Props {
  valoresIniciales?: Partial<ValoresCaja>;
  numeroOpcional?: boolean;
  textoBoton: string;
  onEnviar: (valores: ValoresCaja) => Promise<void>;
  onCancelar?: () => void;
  // Los demas monitores del directorio, para avisar si alguno ya tiene
  // registrada esta misma caja.
  companeros?: MonitorPublico[];
}

interface Pendiente {
  valores: ValoresCaja;
  duplicados: MonitorPublico[];
}

// Uso el mismo formulario para "abrir caja nueva" y para "¿empezaste otra
// hoy?" al cerrar una -son los mismos cuatro campos, y repetirlo en los dos
// lugares solo invitaba a que un dia arreglara uno y se me olvidara el otro.
export function CajaForm({ valoresIniciales, numeroOpcional, textoBoton, onEnviar, onCancelar, companeros = [] }: Props) {
  const [numero, setNumero] = useState(valoresIniciales?.numero ?? "");
  const [carpetas, setCarpetas] = useState(valoresIniciales?.carpetas?.toString() ?? "");
  const [anio, setAnio] = useState(valoresIniciales?.anioDocumentos?.toString() ?? "");
  const [clasificacion, setClasificacion] = useState(valoresIniciales?.clasificacion ?? "INACTIVA");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [pendiente, setPendiente] = useState<Pendiente | null>(null);

  async function guardar(valores: ValoresCaja) {
    setPendiente(null);
    setEnviando(true);
    try {
      await onEnviar(valores);
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (enviando) return;
    setError("");
    const numeroLimpio = numero.trim();
    let valores: ValoresCaja;
    if (numeroOpcional && !numeroLimpio) {
      valores = { numero: "", carpetas: 0, anioDocumentos: null, clasificacion, compartidaCon: null };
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
      valores = { numero: numeroLimpio, carpetas: carpetasNum, anioDocumentos: anioNum, clasificacion, compartidaCon: null };
    }
    // Si un compañero ya tiene esta caja (mismo numero, año y
    // clasificacion) no adivino: pregunto si es la misma caja fisica.
    const duplicados = valores.numero
      ? posiblesDuplicados("", companeros, valores.numero, valores.anioDocumentos, valores.clasificacion)
      : [];
    if (duplicados.length) return setPendiente({ valores, duplicados });
    await guardar(valores);
  }

  return (
    <form className="form" onSubmit={enviar} onChange={() => setPendiente(null)}>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="cf-numero">Número de caja{numeroOpcional ? " (opcional)" : ""}</label>
          <input id="cf-numero" value={numero} onChange={(e) => setNumero(e.target.value)} type="number" min={1} inputMode="numeric" />
        </div>
        <div className="field">
          <label htmlFor="cf-carpetas">Carpetas</label>
          <input id="cf-carpetas" value={carpetas} onChange={(e) => setCarpetas(e.target.value)} type="number" min={1} inputMode="numeric" />
        </div>
        <div className="field">
          <label htmlFor="cf-anio">Año de los documentos</label>
          <input id="cf-anio" value={anio} onChange={(e) => setAnio(e.target.value)} type="number" min={1900} inputMode="numeric" />
        </div>
        <div className="field">
          <label htmlFor="cf-clasif">Clasificación</label>
          <select id="cf-clasif" value={clasificacion} onChange={(e) => setClasificacion(e.target.value)}>
            <option value="ACTIVA">Activa</option>
            <option value="INACTIVA">Inactiva</option>
          </select>
        </div>
      </div>
      {error && <div className="error-msg">{error}</div>}
      {pendiente && (
        <div className="alerta-duplicado" role="alert">
          <p>
            La caja <strong>{pendiente.valores.numero}</strong> de{" "}
            {nombreGrupo({ anio: pendiente.valores.anioDocumentos!, clasificacion: pendiente.valores.clasificacion as "ACTIVA" | "INACTIVA" })}{" "}
            también la tiene registrada {listaNatural(pendiente.duplicados.map((m) => m.nombre))}. ¿Es la misma caja o es otra?
          </p>
          <div className="acciones">
            <button
              type="button"
              className="btn-primary btn-sm"
              disabled={enviando}
              onClick={() => guardar({ ...pendiente.valores, compartidaCon: pendiente.duplicados[0].id })}
            >
              Es la misma caja
            </button>
            <button type="button" className="btn-secondary btn-sm" disabled={enviando} onClick={() => guardar(pendiente.valores)}>
              Es otra caja
            </button>
          </div>
          <span className="hint">Si es la misma, en el informe conjunto se cuenta una sola vez.</span>
        </div>
      )}
      <div className="acciones">
        <button className="btn-primary" type="submit" disabled={enviando || !!pendiente}>
          {enviando ? "Guardando…" : textoBoton}
        </button>
        {onCancelar && (
          <button className="btn-secondary" type="button" onClick={onCancelar} disabled={enviando}>Cancelar</button>
        )}
      </div>
    </form>
  );
}
