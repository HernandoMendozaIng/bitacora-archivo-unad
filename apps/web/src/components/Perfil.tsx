import { useEffect, useRef, useState } from "react";
import type { Usuario } from "@bitacora/core";
import { actualizarTipologia, mensajeError } from "../lib/repo";

interface Props {
  usuario: Usuario;
  onCerrar: () => void;
  onGuardado: (usuario: Usuario) => void;
}

// La tipologia es lo que sale debajo del nombre en los informes, asi que
// cada monitor debe poder corregirla si al registrarse dejo la de defecto.
export function Perfil({ usuario, onCerrar, onGuardado }: Props) {
  const dialogoRef = useRef<HTMLDialogElement>(null);
  const [tipologia, setTipologia] = useState(usuario.rol);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    dialogoRef.current?.showModal();
  }, []);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const limpia = tipologia.trim();
    if (!limpia) return setError("Escribe tu tipología de monitor.");
    setGuardando(true);
    setError("");
    try {
      await actualizarTipologia(usuario.cedula, limpia);
      onGuardado({ ...usuario, rol: limpia });
      onCerrar();
    } catch (err) {
      setError(mensajeError(err));
      setGuardando(false);
    }
  }

  return (
    <dialog
      ref={dialogoRef}
      className="modal"
      onClose={onCerrar}
      onClick={(e) => { if (e.target === dialogoRef.current) onCerrar(); }}
      aria-labelledby="titulo-perfil"
    >
      <form onSubmit={guardar}>
        <div className="modal-cuerpo">
          <div>
            <div className="eyebrow">Perfil</div>
            <h2 id="titulo-perfil">{usuario.nombre}</h2>
          </div>
          <div className="field">
            <label htmlFor="perfil-tipologia">Tipología de monitor</label>
            <input
              id="perfil-tipologia"
              value={tipologia}
              onChange={(e) => setTipologia(e.target.value)}
              maxLength={120}
            />
            <span className="hint">Aparece debajo de tu nombre en los informes.</span>
          </div>
          {error && <div className="error-msg">{error}</div>}
        </div>
        <div className="modal-pie">
          <div className="derecha">
            <button type="button" className="btn-secondary" onClick={onCerrar} disabled={guardando}>
              Cancelar
            </button>
            <button type="submit" className="btn-primary" disabled={guardando}>
              {guardando ? "Guardando…" : "Guardar"}
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
