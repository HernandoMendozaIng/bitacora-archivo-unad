// Panel de Registro y Control: inicio, usuarios, base y asignaciones.

import { useEffect, useState } from "react";
import type { Acceso, Cuenta, Usuario } from "@bitacora/core";
import { ACCESOS_ASIGNABLES, ACCESOS_DESARROLLADOR, NOMBRE_ACCESO, pinValido } from "@bitacora/core";
import {
  IngresoError,
  actualizarCuenta,
  crearCuenta,
  escucharCuentas,
  listarUsuarios,
  restablecerPin,
  type Sesion,
} from "../lib/cuentas";
import { Encabezado } from "./Encabezado";
import { Inicio } from "./Inicio";
import { BaseExpedientes } from "./BaseExpedientes";
import { Asignaciones } from "./Asignaciones";
import { Perfil } from "./Perfil";

interface Props {
  sesion: Sesion;
  onSalir: () => void;
  onUsuario: (u: Usuario) => void;
}

type Vista = "inicio" | "usuarios" | "base" | "asignaciones";
const NOMBRE_VISTA: Record<Vista, string> = {
  inicio: "Inicio",
  usuarios: "Usuarios",
  base: "Base",
  asignaciones: "Asignaciones",
};

// Registro y Control administra: crea las cuentas y los PIN, importa y
// edita la base de historias academicas, planea las cajas, reparte metas y
// asignaciones, y ve el mismo tablero de inicio que el Director.
export function PanelRyc({ sesion, onSalir, onUsuario }: Props) {
  const [vista, setVista] = useState<Vista>("inicio");
  const [perfil, setPerfil] = useState(false);
  return (
    <div className="wrap">
      <Encabezado
        usuario={sesion.usuario}
        detalle={NOMBRE_ACCESO.ryc}
        titulo="Registro y Control"
        onPerfil={() => setPerfil(true)}
        onSalir={onSalir}
      />
      <nav className="tabs" role="tablist" aria-label="Secciones">
        {(Object.keys(NOMBRE_VISTA) as Vista[]).map((v) => (
          <button key={v} role="tab" className="tab" aria-selected={vista === v} onClick={() => setVista(v)}>
            {NOMBRE_VISTA[v]}
          </button>
        ))}
      </nav>
      {vista === "inicio" && <Inicio />}
      {vista === "usuarios" && <Usuarios yo={sesion.cuenta} />}
      {vista === "base" && (
        <BaseExpedientes
          autor={{ cedula: sesion.cuenta.cedula, nombre: sesion.usuario.nombre }}
          esRyc
          puedeExportar
        />
      )}
      {vista === "asignaciones" && <Asignaciones por={sesion.usuario.nombre} />}
      {perfil && <Perfil usuario={sesion.usuario} firma={undefined} onCerrar={() => setPerfil(false)} onGuardado={onUsuario} />}
    </div>
  );
}

// PIN al azar de 6 digitos, para no tener que inventarlo.
function pinAlAzar() {
  return String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");
}

interface Aviso {
  titulo: string;
  cedula: string;
  pin: string;
}

// Pestaña Usuarios: crear cuentas, restablecer PIN, cambiar acceso y activar
// o desactivar.
function Usuarios({ yo }: { yo: Cuenta }) {
  const [cuentas, setCuentas] = useState<Cuenta[]>([]);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [error, setError] = useState("");
  const [nuevo, setNuevo] = useState<{ cedula: string; nombre: string; tipologia: string } | null>(null);

  useEffect(() => escucharCuentas(setCuentas), []);
  useEffect(() => {
    listarUsuarios().then(setUsuarios).catch(() => setError("No pude cargar los perfiles."));
  }, [cuentas.length]);

  const porCedula = new Map(usuarios.map((u) => [u.cedula, u]));
  const conCuenta = new Set(cuentas.map((c) => c.cedula));
  // Monitores que ya usaban la bitacora con la cedula sola: tienen perfil
  // y datos, pero todavia no cuenta con PIN.
  const sinCuenta = usuarios.filter((u) => !conCuenta.has(u.cedula)).sort((a, b) => a.nombre.localeCompare(b.nombre));
  const ordenadas = [...cuentas].sort((a, b) => a.acceso.localeCompare(b.acceso) || a.nombre.localeCompare(b.nombre));

  async function restablecer(c: Cuenta) {
    setError("");
    const pin = pinAlAzar();
    try {
      await restablecerPin(c, pin);
      setAviso({ titulo: `PIN nuevo de ${c.nombre}`, cedula: c.cedula, pin });
    } catch (err) {
      setError(err instanceof IngresoError ? err.message : "No se pudo restablecer el PIN.");
    }
  }

  async function cambiar(c: Cuenta, cambios: Partial<Pick<Cuenta, "acceso" | "activo">>) {
    setError("");
    try {
      await actualizarCuenta(c.uid, cambios);
    } catch {
      setError("No se pudo guardar el cambio.");
    }
  }

  return (
    <div className="expedientes">
      {aviso && (
        <div className="aviso-pin" role="status">
          <div>
            <strong>{aviso.titulo}</strong>
            <div>
              Cédula <span className="num">{aviso.cedula}</span> · PIN <span className="pin num">{aviso.pin}</span>
            </div>
            <span className="hint">Entrégaselo a la persona: por seguridad no se vuelve a mostrar. Puede cambiarlo en su Perfil.</span>
          </div>
          <button className="btn-secondary btn-sm" onClick={() => setAviso(null)}>Listo</button>
        </div>
      )}
      {error && <div className="error-msg">{error}</div>}

      <NuevaCuenta
        yo={yo}
        inicial={nuevo}
        onCreada={(a) => { setAviso(a); setNuevo(null); }}
      />

      {sinCuenta.length > 0 && (
        <section className="card tabla-card">
          <div className="card-head">
            <h2>Monitores sin PIN</h2>
            <span className="hint">Ya usaban la bitácora con la cédula; sus datos se conservan al crearles la cuenta.</span>
          </div>
          <table className="tabla-historial">
            <thead><tr><th>Nombre</th><th>Cédula</th><th>Tipología</th><th><span className="sr-only">Acciones</span></th></tr></thead>
            <tbody>
              {sinCuenta.map((u) => (
                <tr key={u.cedula}>
                  <td data-label="Nombre"><strong>{u.nombre}</strong></td>
                  <td data-label="Cédula" className="num">{u.cedula}</td>
                  <td data-label="Tipología">{u.rol}</td>
                  <td className="right acciones-celda">
                    <button
                      className="btn-secondary btn-sm"
                      onClick={() => {
                        setNuevo({ cedula: u.cedula, nombre: u.nombre, tipologia: u.rol });
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    >
                      Crear cuenta
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="card tabla-card">
        <div className="card-head">
          <h2>Cuentas</h2>
          <span className="hint">{cuentas.length} {cuentas.length === 1 ? "cuenta" : "cuentas"}</span>
        </div>
        <table className="tabla-historial">
          <thead>
            <tr><th>Nombre</th><th>Cédula</th><th>Acceso</th><th>Estado</th><th><span className="sr-only">Acciones</span></th></tr>
          </thead>
          <tbody>
            {ordenadas.map((c) => {
              const soyYo = c.uid === yo.uid;
              // Las cuentas de desarrollador y de director no las toca RyC
              // (las reglas tampoco lo permiten): solo se muestran.
              const protegida = (c.acceso === "desarrollador" || c.acceso === "director") && yo.acceso !== "desarrollador";
              const asignables = yo.acceso === "desarrollador" ? ACCESOS_DESARROLLADOR : ACCESOS_ASIGNABLES;
              return (
                <tr key={c.uid}>
                  <td data-label="Nombre">
                    <strong>{c.nombre}</strong>
                    {porCedula.get(c.cedula)?.rol && <div className="hint">{porCedula.get(c.cedula)!.rol}</div>}
                  </td>
                  <td data-label="Cédula" className="num">{c.cedula}</td>
                  <td data-label="Acceso">
                    {c.acceso === "desarrollador" || protegida ? (
                      <span className="pill done">{NOMBRE_ACCESO[c.acceso]}</span>
                    ) : (
                      <select
                        className="selector-chico"
                        value={c.acceso}
                        disabled={soyYo}
                        aria-label={`Acceso de ${c.nombre}`}
                        onChange={(e) => cambiar(c, { acceso: e.target.value as Acceso })}
                      >
                        {asignables.map((a) => (
                          <option key={a} value={a}>{NOMBRE_ACCESO[a]}</option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td data-label="Estado">
                    <span className={`pill ${c.activo ? "done" : "sobran"}`}>{c.activo ? "Activa" : "Desactivada"}</span>
                  </td>
                  <td className="right acciones-celda">
                    <div className="acciones" style={{ justifyContent: "flex-end" }}>
                      {soyYo ? (
                        <span className="hint">Tu PIN se cambia en Perfil</span>
                      ) : protegida ? (
                        <span className="hint">Cuenta protegida</span>
                      ) : (
                        <button className="btn-secondary btn-sm" onClick={() => restablecer(c)}>Restablecer PIN</button>
                      )}
                      {!soyYo && !protegida && (
                        <button className={c.activo ? "btn-danger btn-sm" : "btn-secondary btn-sm"} onClick={() => cambiar(c, { activo: !c.activo })}>
                          {c.activo ? "Desactivar" : "Activar"}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}

// Formulario "Nueva cuenta" con un PIN al azar ya puesto.
function NuevaCuenta({
  yo,
  inicial,
  onCreada,
}: {
  yo: Cuenta;
  inicial: { cedula: string; nombre: string; tipologia: string } | null;
  onCreada: (aviso: Aviso) => void;
}) {
  const [cedula, setCedula] = useState("");
  const [nombre, setNombre] = useState("");
  const [tipologia, setTipologia] = useState("Monitor de acompañamiento estudiantil");
  const [acceso, setAcceso] = useState<Acceso>("monitor");
  const [pin, setPin] = useState(pinAlAzar);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!inicial) return;
    setCedula(inicial.cedula);
    setNombre(inicial.nombre);
    setTipologia(inicial.tipologia || "Monitor de acompañamiento estudiantil");
    setAcceso("monitor");
  }, [inicial]);

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const c = cedula.replace(/\D/g, "");
    if (!c || !nombre.trim()) return setError("Escribe la cédula y el nombre.");
    if (!pinValido(pin)) return setError("El PIN debe tener 6 dígitos.");
    setGuardando(true);
    try {
      await crearCuenta({
        cedula: c,
        nombre: nombre.trim(),
        tipologia: acceso === "monitor" ? tipologia.trim() : NOMBRE_ACCESO[acceso],
        acceso,
        pin,
      });
      onCreada({ titulo: `Cuenta creada: ${nombre.trim()} (${NOMBRE_ACCESO[acceso]})`, cedula: c, pin });
      setCedula("");
      setNombre("");
      setPin(pinAlAzar());
    } catch (err) {
      setError(err instanceof IngresoError ? err.message : "No se pudo crear la cuenta.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="card">
      <div className="card-head"><h2>Nueva cuenta</h2></div>
      <form className="form" onSubmit={crear}>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="nc-cedula">Cédula</label>
            <input id="nc-cedula" value={cedula} onChange={(e) => setCedula(e.target.value)} inputMode="numeric" />
          </div>
          <div className="field">
            <label htmlFor="nc-nombre">Nombre completo</label>
            <input id="nc-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="nc-acceso">Acceso</label>
            <select id="nc-acceso" value={acceso} onChange={(e) => setAcceso(e.target.value as Acceso)}>
              {(yo.acceso === "desarrollador" ? ACCESOS_DESARROLLADOR : ACCESOS_ASIGNABLES).map((a) => (
                <option key={a} value={a}>{NOMBRE_ACCESO[a]}</option>
              ))}
            </select>
          </div>
          {acceso === "monitor" ? (
            <div className="field">
              <label htmlFor="nc-tipologia">Tipología</label>
              <input id="nc-tipologia" value={tipologia} onChange={(e) => setTipologia(e.target.value)} />
            </div>
          ) : <div />}
          <div className="field">
            <label htmlFor="nc-pin">PIN (6 dígitos)</label>
            <div className="acciones">
              <input
                id="nc-pin"
                className="entrada-pin num"
                value={pin}
                inputMode="numeric"
                onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
              />
              <button type="button" className="btn-text btn-sm" onClick={() => setPin(pinAlAzar())}>Otro al azar</button>
            </div>
          </div>
        </div>
        {error && <div className="error-msg">{error}</div>}
        <div className="acciones">
          <button className="btn-primary" type="submit" disabled={guardando}>{guardando ? "Creando…" : "Crear cuenta"}</button>
        </div>
      </form>
    </section>
  );
}
