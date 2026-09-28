import { useEffect, useRef, useState } from "react";
import type { Usuario } from "@bitacora/core";
import { actualizarPerfil, borrarFirma, guardarFirma, mensajeError } from "../lib/repo";
import { FirmaInvalidaError, prepararFirma } from "../lib/firma";

interface Props {
  usuario: Usuario;
  firma: string | null;
  onCerrar: () => void;
  onGuardado: (usuario: Usuario) => void;
}

// Nombre, tipologia y firma son lo que sale al pie de los informes, asi que
// cada monitor debe poder corregirlos por su cuenta.
export function Perfil({ usuario, firma, onCerrar, onGuardado }: Props) {
  const dialogoRef = useRef<HTMLDialogElement>(null);
  const archivoRef = useRef<HTMLInputElement>(null);
  const [nombre, setNombre] = useState(usuario.nombre);
  const [tipologia, setTipologia] = useState(usuario.rol);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [cargandoFirma, setCargandoFirma] = useState(false);
  const [errorFirma, setErrorFirma] = useState("");

  useEffect(() => {
    dialogoRef.current?.showModal();
  }, []);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const cambios = { nombre: nombre.trim(), rol: tipologia.trim() };
    if (!cambios.nombre) return setError("Escribe tu nombre.");
    if (!cambios.rol) return setError("Escribe tu tipología de monitor.");
    setGuardando(true);
    setError("");
    try {
      await actualizarPerfil(usuario.cedula, cambios);
      onGuardado({ ...usuario, ...cambios });
      onCerrar();
    } catch (err) {
      setError(mensajeError(err));
      setGuardando(false);
    }
  }

  // La firma se guarda apenas se elige el archivo, aparte del formulario:
  // es lo que uno espera al "cargar" una imagen.
  async function cargarFirma(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo || !usuario.idPublico) return;
    setCargandoFirma(true);
    setErrorFirma("");
    try {
      await guardarFirma(usuario.idPublico, await prepararFirma(archivo));
    } catch (err) {
      setErrorFirma(err instanceof FirmaInvalidaError ? err.message : mensajeError(err));
    } finally {
      setCargandoFirma(false);
    }
  }

  async function quitarFirma() {
    if (!usuario.idPublico) return;
    setCargandoFirma(true);
    setErrorFirma("");
    try {
      await borrarFirma(usuario.idPublico);
    } catch (err) {
      setErrorFirma(mensajeError(err));
    } finally {
      setCargandoFirma(false);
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
            <h2 id="titulo-perfil">Tus datos en los informes</h2>
          </div>
          <div className="field">
            <label htmlFor="perfil-nombre">Nombre completo</label>
            <input id="perfil-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={120} autoComplete="name" />
          </div>
          <div className="field">
            <label htmlFor="perfil-tipologia">Tipología de monitor</label>
            <input id="perfil-tipologia" value={tipologia} onChange={(e) => setTipologia(e.target.value)} maxLength={120} />
          </div>

          <div className="field">
            <span className="etiqueta-campo">Firma</span>
            <div className="firma-perfil">
              {firma ? <img src={firma} alt="Tu firma" /> : <span className="hint">Sin firma: tus informes salen solo con tu nombre.</span>}
            </div>
            <div className="acciones">
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => archivoRef.current?.click()}
                disabled={cargandoFirma || !usuario.idPublico}
              >
                {cargandoFirma ? "Guardando…" : firma ? "Cambiar firma" : "Cargar firma"}
              </button>
              {firma && (
                <button type="button" className="btn-danger btn-sm" onClick={quitarFirma} disabled={cargandoFirma}>
                  Quitar firma
                </button>
              )}
              <input ref={archivoRef} type="file" accept="image/png" hidden onChange={cargarFirma} />
            </div>
            <span className="hint">Solo PNG, idealmente con fondo transparente y recortada a la firma.</span>
            {errorFirma && <div className="error-msg">{errorFirma}</div>}
          </div>
          {error && <div className="error-msg">{error}</div>}
        </div>
        <div className="modal-pie">
          <div className="derecha">
            <button type="button" className="btn-secondary" onClick={onCerrar} disabled={guardando}>
              Cerrar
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
