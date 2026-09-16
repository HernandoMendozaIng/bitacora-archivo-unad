import { useState } from "react";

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
  onEnviar: (valores: ValoresCaja) => void;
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

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    const numeroLimpio = numero.trim();
    const carpetasNum = parseInt(carpetas, 10);
    if (!numeroOpcional && (!numeroLimpio || !carpetasNum)) return;
    if (numeroOpcional && !numeroLimpio) {
      onEnviar({ numero: "", carpetas: 0, anioDocumentos: null, clasificacion });
      return;
    }
    onEnviar({
      numero: numeroLimpio,
      carpetas: carpetasNum,
      anioDocumentos: anio ? parseInt(anio, 10) : null,
      clasificacion,
    });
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
      <div className="field-row">
        <button className="btn-primary" type="submit">{textoBoton}</button>
        {onCancelar && (
          <button className="btn-secondary" type="button" onClick={onCancelar}>Cancelar</button>
        )}
      </div>
    </form>
  );
}
