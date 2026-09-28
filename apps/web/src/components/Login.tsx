import { useState } from "react";
import type { Usuario } from "@bitacora/core";
import { TIPOLOGIA_POR_DEFECTO, crearPerfil, iniciarSesion } from "../lib/sesion";

interface Props {
  onIngreso: (usuario: Usuario) => void;
}

// Entrada de una sola pantalla: cedula, y si no existe perfil se pide el
// nombre ahi mismo. Nada de contraseñas -entre companeros de la misma
// oficina eso solo agrega friccion sin sumar mucha seguridad real.
export function Login({ onIngreso }: Props) {
  const [cedula, setCedula] = useState("");
  const [nombre, setNombre] = useState("");
  const [tipologia, setTipologia] = useState(TIPOLOGIA_POR_DEFECTO);
  const [pidiendoNombre, setPidiendoNombre] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

  async function continuar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const cedulaLimpia = cedula.trim();
    if (!cedulaLimpia) return;
    setCargando(true);
    try {
      if (pidiendoNombre) {
        if (!nombre.trim()) return;
        const usuario = await crearPerfil(cedulaLimpia, nombre.trim(), tipologia.trim());
        onIngreso(usuario);
        return;
      }
      const usuario = await iniciarSesion(cedulaLimpia);
      if (usuario) {
        onIngreso(usuario);
      } else {
        setPidiendoNombre(true);
      }
    } catch {
      setError("No pude conectar con la base de datos. Revisa tu conexión e intenta de nuevo.");
    } finally {
      setCargando(false);
    }
  }

  return (
    <main className="login">
      <div className="login-card">
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div className="eyebrow">Registro documental · UNAD</div>
          <h1>Bitácora de Archivo</h1>
          <p className="hint" style={{ margin: 0 }}>
            Entra con tu número de cédula. Si es tu primera vez, te pediremos tu nombre.
          </p>
        </div>
        <form className="form" onSubmit={continuar}>
          <div className="field">
            <label htmlFor="cedula">Número de cédula</label>
            <input
              id="cedula"
              value={cedula}
              onChange={(e) => {
                setCedula(e.target.value);
                setPidiendoNombre(false);
              }}
              inputMode="numeric"
              autoComplete="username"
              autoFocus
              required
            />
          </div>
          {pidiendoNombre && (
            <div className="field">
              <label htmlFor="nombre">No encontré esa cédula. ¿Cómo te llamas?</label>
              <input
                id="nombre"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Nombre completo"
                autoComplete="name"
                autoFocus
                required
              />
            </div>
          )}
          {pidiendoNombre && (
            <div className="field">
              <label htmlFor="tipologia">Tipología de monitor</label>
              <input
                id="tipologia"
                value={tipologia}
                onChange={(e) => setTipologia(e.target.value)}
                maxLength={120}
                required
              />
              <span className="hint">Cámbiala si tu monitoría no es de acompañamiento estudiantil.</span>
            </div>
          )}
          {error && <div className="error-msg">{error}</div>}
          <button className="btn-primary" type="submit" disabled={cargando}>
            {cargando ? "Entrando…" : pidiendoNombre ? "Crear perfil y entrar" : "Entrar"}
          </button>
        </form>
      </div>
    </main>
  );
}
