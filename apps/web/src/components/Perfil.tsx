// Ventana de perfil: nombre, tipologia, color, firma, PIN y (para el
// desarrollador) el modo de vista.

import { useEffect, useRef, useState } from "react";
import type { Usuario } from "@bitacora/core";
import { COLORES_MONITOR, pinValido } from "@bitacora/core";
import { IngresoError, cambiarMiPin } from "../lib/cuentas";
import { useModo } from "../lib/modo";
import { actualizarPerfil, borrarFirma, guardarFirma, mensajeError } from "../lib/repo";
import { FirmaInvalidaError, prepararFirma } from "../lib/firma";

interface Props {
  usuario: Usuario;
  // null = este perfil no maneja firma (RyC y Director no firman informes).
  firma: string | null | undefined;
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
  const [color, setColor] = useState<string | null>(usuario.color ?? null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [cargandoFirma, setCargandoFirma] = useState(false);
  const [errorFirma, setErrorFirma] = useState("");
  const [pinActual, setPinActual] = useState("");
  const [pinNuevo, setPinNuevo] = useState("");
  const [estadoPin, setEstadoPin] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [cambiandoPin, setCambiandoPin] = useState(false);
  const modo = useModo();

  async function cambiarPin() {
    setEstadoPin(null);
    if (!pinValido(pinActual) || !pinValido(pinNuevo)) return setEstadoPin({ tipo: "error", texto: "Los PIN tienen 6 dígitos." });
    setCambiandoPin(true);
    try {
      await cambiarMiPin(pinActual, pinNuevo);
      setPinActual("");
      setPinNuevo("");
      setEstadoPin({ tipo: "ok", texto: "Listo: desde ahora entras con el PIN nuevo." });
    } catch (err) {
      setEstadoPin({ tipo: "error", texto: err instanceof IngresoError ? err.message : "No se pudo cambiar el PIN." });
    } finally {
      setCambiandoPin(false);
    }
  }

  useEffect(() => {
    dialogoRef.current?.showModal();
  }, []);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const cambios = { nombre: nombre.trim(), rol: tipologia.trim(), ...(firma !== undefined ? { color } : {}) };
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
          {modo.puedeCambiar && (
            <div className="field">
              <span className="etiqueta-campo">Modo de vista</span>
              <div className="tabs selector-modo" role="radiogroup" aria-label="Modo de vista">
                {([["monitor", "Monitor"], ["ryc", "Registro y Control"], ["director", "Director"]] as const).map(([m, texto]) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    className="tab"
                    aria-checked={modo.modo === m}
                    onClick={() => { modo.cambiar(m); onCerrar(); }}
                  >
                    {texto}
                  </button>
                ))}
              </div>
              <span className="hint">Como desarrollador puedes usar la app en cualquiera de los tres modos.</span>
            </div>
          )}
          <div className="field">
            <label htmlFor="perfil-nombre">Nombre completo</label>
            <input id="perfil-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={120} autoComplete="name" />
          </div>
          <div className="field">
            <label htmlFor="perfil-tipologia">Tipología de monitor</label>
            <input id="perfil-tipologia" value={tipologia} onChange={(e) => setTipologia(e.target.value)} maxLength={120} />
          </div>
          {firma !== undefined && (
            <div className="field">
              <span className="etiqueta-campo">Tu color</span>
              <div className="colores-monitor" role="radiogroup" aria-label="Tu color">
                {COLORES_MONITOR.map((c) => (
                  <button
                    key={c.valor}
                    type="button"
                    role="radio"
                    aria-checked={color === c.valor}
                    aria-label={c.nombre}
                    title={c.nombre}
                    style={{ background: c.valor }}
                    onClick={() => setColor(c.valor)}
                  />
                ))}
              </div>
              <span className="hint">Los expedientes que organices se resaltan con este color en la base, el tablero y el Excel.</span>
            </div>
          )}

          {firma !== undefined && (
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
          )}

          <div className="field">
            <span className="etiqueta-campo">Cambiar PIN</span>
            <div className="acciones">
              <input
                className="entrada-pin"
                type="password"
                inputMode="numeric"
                placeholder="PIN actual"
                aria-label="PIN actual"
                autoComplete="current-password"
                value={pinActual}
                onChange={(e) => setPinActual(e.target.value.replace(/\D/g, "").slice(0, 6))}
              />
              <input
                className="entrada-pin"
                type="password"
                inputMode="numeric"
                placeholder="PIN nuevo"
                aria-label="PIN nuevo"
                autoComplete="new-password"
                value={pinNuevo}
                onChange={(e) => setPinNuevo(e.target.value.replace(/\D/g, "").slice(0, 6))}
              />
              <button type="button" className="btn-secondary btn-sm" onClick={cambiarPin} disabled={cambiandoPin}>
                {cambiandoPin ? "Cambiando…" : "Cambiar PIN"}
              </button>
            </div>
            {estadoPin && <div className={estadoPin.tipo === "ok" ? "ok-msg" : "error-msg"}>{estadoPin.texto}</div>}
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
