import { useEffect, useState } from "react";
import type { Caja, RegistroDiario, Usuario } from "@bitacora/core";
import { esSabado, hoyStr } from "@bitacora/core";
import { Login } from "./components/Login";
import { StatTiles } from "./components/StatTiles";
import { HoyPanel } from "./components/HoyPanel";
import { Historial } from "./components/Historial";
import { InformeSemanal } from "./components/InformeSemanal";
import { cedulaGuardada, cerrarSesion, buscarUsuario } from "./lib/sesion";
import { entrarAnonimo } from "./firebase";
import { escucharCajas, escucharRegistroHoy } from "./lib/repo";

type Vista = "hoy" | "historial" | "informe";

export default function App() {
  const [usuario, setUsuario] = useState<Usuario | null | "cargando">("cargando");
  const [cajas, setCajas] = useState<Caja[]>([]);
  const [registroHoy, setRegistroHoy] = useState<RegistroDiario | null>(null);
  const [vista, setVista] = useState<Vista>("hoy");

  // Si ya habia una cedula guardada en este navegador, entro directo sin
  // pedirla de nuevo -el login por cedula es para identificarme una vez,
  // no para repetirlo cada dia.
  useEffect(() => {
    const cedula = cedulaGuardada();
    if (!cedula) {
      setUsuario(null);
      return;
    }
    entrarAnonimo()
      .then(() => buscarUsuario(cedula))
      .then((u) => setUsuario(u))
      .catch(() => setUsuario(null));
  }, []);

  useEffect(() => {
    if (!usuario || usuario === "cargando") return;
    const detenerCajas = escucharCajas(usuario.cedula, setCajas);
    const detenerRegistro = escucharRegistroHoy(usuario.cedula, setRegistroHoy);
    return () => {
      detenerCajas();
      detenerRegistro();
    };
  }, [usuario]);

  if (usuario === "cargando") return null;
  if (!usuario) return <Login onIngreso={setUsuario} />;

  // Ordeno primero para que, si por datos viejos quedaran dos cajas en curso,
  // siempre se tome la mas reciente y no la que Firestore devuelva primero.
  const recientes = [...cajas].sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio));
  const cajaActiva = recientes.find((c) => c.estado === "en_progreso") ?? null;
  const ultimaCaja = recientes[0] ?? null;

  return (
    <div className="wrap">
      <header style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <div className="eyebrow">Registro documental · {usuario.rol}</div>
        <h1>Bitácora de Archivo</h1>
        <div className="hint">
          {usuario.nombre} · cédula {usuario.cedula}{" "}
          <button className="btn-text" onClick={() => { cerrarSesion(); setUsuario(null); }}>
            cambiar de usuario
          </button>
        </div>
        {esSabado(hoyStr()) && (
          <button className="btn-text" style={{ alignSelf: "flex-start" }} onClick={() => setVista("informe")}>
            Hoy es sábado — genera el informe semanal →
          </button>
        )}
      </header>

      <StatTiles cajas={cajas} cajaActiva={cajaActiva} />

      <nav className="field-row">
        <button className={vista === "hoy" ? "btn-primary" : "btn-secondary"} onClick={() => setVista("hoy")}>Jornada de hoy</button>
        <button className={vista === "historial" ? "btn-primary" : "btn-secondary"} onClick={() => setVista("historial")}>Historial</button>
        <button className={vista === "informe" ? "btn-primary" : "btn-secondary"} onClick={() => setVista("informe")}>Informe semanal</button>
      </nav>

      {vista === "hoy" && (
        <HoyPanel usuario={usuario} cajaActiva={cajaActiva} registroHoy={registroHoy} ultimaCaja={ultimaCaja} />
      )}
      {vista === "historial" && <Historial cedula={usuario.cedula} cajas={cajas} />}
      {vista === "informe" && <InformeSemanal usuario={usuario} cajas={cajas} cajaActiva={cajaActiva} />}
    </div>
  );
}
