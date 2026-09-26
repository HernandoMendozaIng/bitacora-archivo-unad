import { useEffect, useState } from "react";
import type { Caja, MetasPorAnio, RegistroDiario, Usuario } from "@bitacora/core";
import { esSabado, hoyStr } from "@bitacora/core";
import { Login } from "./components/Login";
import { StatTiles } from "./components/StatTiles";
import { AvanceAnios } from "./components/AvanceAnios";
import { HoyPanel } from "./components/HoyPanel";
import { Historial } from "./components/Historial";
import { Informe } from "./components/Informe";
import { cedulaGuardada, cerrarSesion, buscarUsuario } from "./lib/sesion";
import { entrarAnonimo } from "./firebase";
import { escucharCajas, escucharMetas, escucharRegistroHoy } from "./lib/repo";

type Vista = "hoy" | "historial" | "informe";

export default function App() {
  const [usuario, setUsuario] = useState<Usuario | null | "cargando">("cargando");
  const [cajas, setCajas] = useState<Caja[]>([]);
  const [metas, setMetas] = useState<MetasPorAnio>({});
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
    const detenerMetas = escucharMetas(usuario.cedula, setMetas);
    return () => {
      detenerCajas();
      detenerRegistro();
      detenerMetas();
    };
  }, [usuario]);

  if (usuario === "cargando") return <div className="cargando">Cargando…</div>;
  if (!usuario) return <Login onIngreso={setUsuario} />;

  // Ordeno primero para que, si por datos viejos quedaran dos cajas en curso,
  // siempre se tome la mas reciente y no la que Firestore devuelva primero.
  const recientes = [...cajas].sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio));
  const cajaActiva = recientes.find((c) => c.estado === "en_progreso") ?? null;
  const ultimaCaja = recientes[0] ?? null;

  const pestañas: { id: Vista; texto: string }[] = [
    { id: "hoy", texto: "Jornada de hoy" },
    { id: "historial", texto: "Historial" },
    { id: "informe", texto: "Informe" },
  ];

  return (
    <div className="wrap">
      <header className="app-header">
        <div className="titulo">
          <div className="eyebrow">Registro documental · UNAD</div>
          <h1>Bitácora de Archivo</h1>
        </div>
        <div className="usuario-chip">
          <div className="avatar" aria-hidden>{iniciales(usuario.nombre)}</div>
          <div className="datos">
            <span className="nombre">{usuario.nombre}</span>
            <span className="rol">{usuario.rol}</span>
          </div>
          <button className="btn-text btn-sm" onClick={() => { cerrarSesion(); setUsuario(null); }}>
            Salir
          </button>
        </div>
      </header>

      {esSabado(hoyStr()) && vista !== "informe" && (
        <div className="aviso">
          <span>Hoy es sábado: es día de enviar el informe semanal al director.</span>
          <button className="btn-primary btn-sm" onClick={() => setVista("informe")}>Generar informe</button>
        </div>
      )}

      <StatTiles cajas={cajas} cajaActiva={cajaActiva} />
      <AvanceAnios cedula={usuario.cedula} cajas={cajas} metas={metas} />

      <nav className="tabs" role="tablist" aria-label="Secciones">
        {pestañas.map((p) => (
          <button
            key={p.id}
            role="tab"
            className="tab"
            aria-selected={vista === p.id}
            onClick={() => setVista(p.id)}
          >
            {p.texto}
          </button>
        ))}
      </nav>

      {vista === "hoy" && (
        <HoyPanel usuario={usuario} cajaActiva={cajaActiva} registroHoy={registroHoy} ultimaCaja={ultimaCaja} />
      )}
      {vista === "historial" && <Historial cedula={usuario.cedula} cajas={cajas} />}
      {vista === "informe" && <Informe usuario={usuario} cajas={cajas} metas={metas} />}
    </div>
  );
}

function iniciales(nombre: string) {
  const partes = nombre.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? "") + (partes[1]?.[0] ?? "")).toUpperCase();
}
