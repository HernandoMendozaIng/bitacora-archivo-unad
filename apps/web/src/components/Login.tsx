// Pantalla de ingreso.

import { useEffect, useState } from "react";
import { pinValido } from "@bitacora/core";
import { IngresoError, configuracionInicial, ingresar, sistemaIniciado, type Sesion } from "../lib/cuentas";
import { BotonTema } from "./BotonTema";
import { DEMO, MARCA } from "../demo";

interface Props {
  onIngreso: (sesion: Sesion) => void;
}

// Ingreso con cedula + PIN. Las cuentas las crea Registro y Control; la
// unica excepcion es la configuracion inicial (la cuenta del desarrollador),
// que aparece solo mientras no exista ninguna cuenta.
export function Login({ onIngreso }: Props) {
  const [iniciado, setIniciado] = useState<boolean | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    sistemaIniciado()
      .then(setIniciado)
      .catch(() => setError("No pude conectar con la base de datos. Revisa tu conexión y recarga."));
  }, []);

  return (
    <main className="login">
      <div className="login-tema"><BotonTema /></div>
      <div className="login-card">
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div className="eyebrow">{MARCA}</div>
          <h1>Bitácora de Archivo</h1>
        </div>
        {error && <div className="error-msg">{error}</div>}
        {iniciado === null && !error && <p className="hint">Cargando…</p>}
        {iniciado === true && <FormIngreso onIngreso={onIngreso} />}
        {iniciado === false && <FormInicial onIngreso={onIngreso} />}
      </div>
    </main>
  );
}

// Formulario de ingreso: cedula + PIN.
function FormIngreso({ onIngreso }: Props) {
  const [cedula, setCedula] = useState("");
  const [pin, setPin] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

  async function continuar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const c = cedula.replace(/\D/g, "");
    if (!c) return setError("Escribe tu número de cédula.");
    if (!pinValido(pin)) return setError("El PIN tiene 6 dígitos.");
    setCargando(true);
    try {
      onIngreso(await ingresar(c, pin));
    } catch (err) {
      setError(err instanceof IngresoError ? err.message : "No pude conectar. Intenta de nuevo.");
      setCargando(false);
    }
  }

  return (
    <form className="form" onSubmit={continuar}>
      <p className="hint" style={{ margin: 0 }}>Entra con tu cédula y tu PIN de 6 dígitos.</p>
      {DEMO && (
        <div className="aviso">
          <span>
            <strong>Demo con datos ficticios.</strong> Nombres, cédulas y expedientes son inventados. Entra con la
            cédula <strong>{DEMO.cedula}</strong> y el PIN <strong>{DEMO.pin}</strong>; desde el perfil puedes cambiar
            entre los modos monitor, Registro y Control y director.
          </span>
          <button type="button" className="btn-secondary" onClick={() => { setCedula(DEMO?.cedula ?? ""); setPin(DEMO?.pin ?? ""); }}>
            Usar la cuenta demo
          </button>
        </div>
      )}
      <div className="field">
        <label htmlFor="cedula">Número de cédula</label>
        <input id="cedula" value={cedula} onChange={(e) => setCedula(e.target.value)} inputMode="numeric" autoComplete="username" autoFocus />
      </div>
      <div className="field">
        <label htmlFor="pin">PIN</label>
        <input
          id="pin"
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
          type="password"
          inputMode="numeric"
          autoComplete="current-password"
        />
        <span className="hint">¿No tienes PIN o lo olvidaste? Pídeselo a Registro y Control.</span>
      </div>
      {error && <div className="error-msg">{error}</div>}
      <button className="btn-primary" type="submit" disabled={cargando}>
        {cargando ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}

// Configuracion inicial: crea la cuenta del desarrollador (solo la primera vez).
function FormInicial({ onIngreso }: Props) {
  const [cedula, setCedula] = useState("");
  const [nombre, setNombre] = useState("");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const c = cedula.replace(/\D/g, "");
    if (!c || !nombre.trim()) return setError("Escribe la cédula y el nombre.");
    if (!pinValido(pin)) return setError("El PIN debe tener 6 dígitos.");
    if (pin !== pin2) return setError("Los PIN no coinciden.");
    setCargando(true);
    try {
      onIngreso(await configuracionInicial({ cedula: c, nombre: nombre.trim(), tipologia: "Monitor de acompañamiento estudiantil", pin }));
    } catch (err) {
      setError(err instanceof IngresoError ? err.message : "No se pudo crear la cuenta.");
      setCargando(false);
    }
  }

  return (
    <form className="form" onSubmit={crear}>
      <div className="aviso">
        <span>
          <strong>Configuración inicial.</strong> Crea la cuenta del desarrollador, con acceso completo. Desde ella se
          crean las cuentas de Registro y Control, el director y los monitores. Si esa cédula ya usaba la bitácora,
          conserva todos sus datos.
        </span>
      </div>
      <div className="field">
        <label htmlFor="ini-cedula">Cédula</label>
        <input id="ini-cedula" value={cedula} onChange={(e) => setCedula(e.target.value)} inputMode="numeric" />
      </div>
      <div className="field">
        <label htmlFor="ini-nombre">Nombre completo</label>
        <input id="ini-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="name" />
      </div>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="ini-pin">PIN (6 dígitos)</label>
          <input id="ini-pin" type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))} autoComplete="new-password" />
        </div>
        <div className="field">
          <label htmlFor="ini-pin2">Repite el PIN</label>
          <input id="ini-pin2" type="password" inputMode="numeric" value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, "").slice(0, 6))} autoComplete="new-password" />
        </div>
      </div>
      {error && <div className="error-msg">{error}</div>}
      <button className="btn-primary" type="submit" disabled={cargando}>
        {cargando ? "Creando…" : "Crear cuenta del desarrollador"}
      </button>
    </form>
  );
}
