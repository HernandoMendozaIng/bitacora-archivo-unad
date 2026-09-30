// Pantalla principal: ingreso, y despues el panel que corresponde a cada
// persona (monitor, Registro y Control o Director).

import { Suspense, lazy, useEffect, useRef, useState } from "react";
import type { Asignacion, Caja, Meta, Modo, RegistroDiario, Usuario } from "@bitacora/core";
import { esSabado, hoyStr } from "@bitacora/core";
import { Login } from "./components/Login";
import { StatTiles } from "./components/StatTiles";
import { AvanceGrupos } from "./components/AvanceGrupos";
import { Perfil } from "./components/Perfil";
import { Encabezado } from "./components/Encabezado";
import { HoyPanel } from "./components/HoyPanel";
import { Historial } from "./components/Historial";
// Las pantallas grandes se descargan solo cuando se abren: un monitor no
// baja el panel de RyC, y nadie baja el informe hasta que lo pide. Asi la
// app abre mas rapido, sobre todo en el celular.
const Informe = lazy(() => import("./components/Informe").then((m) => ({ default: m.Informe })));
const Expedientes = lazy(() => import("./components/Expedientes").then((m) => ({ default: m.Expedientes })));
const BaseExpedientes = lazy(() => import("./components/BaseExpedientes").then((m) => ({ default: m.BaseExpedientes })));
const PanelRyc = lazy(() => import("./components/PanelRyc").then((m) => ({ default: m.PanelRyc })));
const PanelDirector = lazy(() => import("./components/PanelDirector").then((m) => ({ default: m.PanelDirector })));

const Cargando = () => <div className="card vacio">Cargando…</div>;
import { escucharSesion, salir, type Sesion } from "./lib/cuentas";
import { asignarIdPublico, escucharCajas, escucharMetas, escucharRegistroHoy } from "./lib/repo";
import { nuevoIdPublico, tieneExpedientes } from "./lib/firma";
import { useEquipo } from "./lib/useEquipo";
import { escucharMiAsignacion } from "./lib/asignaciones";
import { ContextoModo, guardarModo, modoGuardado } from "./lib/modo";

type Vista = "hoy" | "historial" | "informe" | "expedientes" | "base";

// Cada acceso tiene su propia pantalla: el monitor su bitacora, Registro y
// Control su panel de administracion, y el Director el tablero de inicio.
export default function App() {
  const [sesion, setSesion] = useState<Sesion | null | "cargando">("cargando");

  // La sesion guardada solo se toma al abrir la app. Despues mandan el
  // ingreso y el "Salir": al crear una cuenta, Firebase avisa del cambio
  // de sesion antes de que la cuenta este guardada, y ese aviso no debe
  // devolver a la pantalla de ingreso.
  useEffect(() => escucharSesion((s) => setSesion((previa) => (previa === "cargando" ? s : previa))), []);

  if (sesion === "cargando") return <div className="cargando">Cargando…</div>;
  if (!sesion) return <Login onIngreso={setSesion} />;
  return <ConSesion sesion={sesion} onSesion={setSesion} />;
}

// Con sesion abierta: decide que pantalla mostrar segun el acceso (o el
// modo, si es el desarrollador).
function ConSesion({ sesion, onSesion }: { sesion: Sesion; onSesion: (s: Sesion | null) => void }) {
  const esDesarrollador = sesion.cuenta.acceso === "desarrollador";
  const [modoElegido, setModoElegido] = useState<Modo>(modoGuardado);
  const modo: Modo = esDesarrollador ? modoElegido : (sesion.cuenta.acceso as Modo);
  const contexto = {
    modo,
    puedeCambiar: esDesarrollador,
    cambiar: (m: Modo) => { guardarModo(m); setModoElegido(m); },
  };

  const cerrar = () => { salir().finally(() => onSesion(null)); };
  const conUsuario = (usuario: Usuario) => onSesion({ ...sesion, usuario });
  return (
    <ContextoModo.Provider value={contexto}>
      <Suspense fallback={<div className="cargando">Cargando…</div>}>
        {modo === "ryc" && <PanelRyc sesion={sesion} onSalir={cerrar} onUsuario={conUsuario} />}
        {modo === "director" && <PanelDirector sesion={sesion} onSalir={cerrar} onUsuario={conUsuario} />}
        {modo === "monitor" && <AppMonitor usuario={sesion.usuario} onUsuario={conUsuario} onSalir={cerrar} />}
      </Suspense>
    </ContextoModo.Provider>
  );
}

// La app del monitor: escucha sus cajas, metas y jornada, y muestra el tablero.
function AppMonitor({ usuario, onUsuario, onSalir }: { usuario: Usuario; onUsuario: (u: Usuario) => void; onSalir: () => void }) {
  const [cajas, setCajas] = useState<Caja[]>([]);
  const [metas, setMetas] = useState<Meta[]>([]);
  const [cargado, setCargado] = useState({ cajas: false, metas: false });
  const [registroHoy, setRegistroHoy] = useState<RegistroDiario | null>(null);

  // Me suscribo por cedula, no por el objeto usuario: asi asignarle el id
  // publico o cambiar la tipologia no corta y reabre las escuchas.
  const cedula = usuario.cedula;
  useEffect(() => {
    setCargado({ cajas: false, metas: false });
    const detenerCajas = escucharCajas(cedula, (c) => {
      setCajas(c);
      setCargado((x) => ({ ...x, cajas: true }));
    });
    const detenerRegistro = escucharRegistroHoy(cedula, setRegistroHoy);
    const detenerMetas = escucharMetas(cedula, (m) => {
      setMetas(m);
      setCargado((x) => ({ ...x, metas: true }));
    });
    return () => {
      detenerCajas();
      detenerRegistro();
      detenerMetas();
    };
  }, [cedula]);

  // Los perfiles creados antes del directorio del equipo no tienen id
  // publico: se lo asigno la primera vez que entran con esta version.
  const asignando = useRef(false);
  useEffect(() => {
    if (usuario.idPublico || asignando.current) return;
    asignando.current = true;
    const idPublico = nuevoIdPublico();
    asignarIdPublico(usuario.cedula, idPublico)
      .then(() => onUsuario({ ...usuario, idPublico }))
      .catch(() => {});
  }, [usuario, onUsuario]);

  return (
    <Tablero
      usuario={usuario}
      cajas={cajas}
      metas={metas}
      datosListos={cargado.cajas && cargado.metas}
      registroHoy={registroHoy}
      onUsuario={onUsuario}
      onSalir={onSalir}
    />
  );
}

interface PropsTablero {
  usuario: Usuario;
  cajas: Caja[];
  metas: Meta[];
  datosListos: boolean;
  registroHoy: RegistroDiario | null;
  onUsuario: (u: Usuario) => void;
  onSalir: () => void;
}

// Separado de App para poder usar el hook del equipo, que necesita un
// usuario ya cargado.
function Tablero({ usuario, cajas, metas, datosListos, registroHoy, onUsuario, onSalir }: PropsTablero) {
  const [vista, setVista] = useState<Vista>("hoy");
  const [editandoPerfil, setEditandoPerfil] = useState(false);
  const [conExpedientes, setConExpedientes] = useState(false);
  useEffect(() => {
    tieneExpedientes(usuario.cedula).then(setConExpedientes).catch(() => {});
  }, [usuario.cedula]);
  const equipo = useEquipo(usuario, cajas, metas, datosListos);
  const [asignacion, setAsignacion] = useState<Asignacion | null>(null);
  useEffect(() => escucharMiAsignacion(usuario.cedula, setAsignacion), [usuario.cedula]);

  // Ordeno primero para que, si por datos viejos quedaran dos cajas en curso,
  // siempre se tome la mas reciente y no la que Firestore devuelva primero.
  const recientes = [...cajas].sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio));
  const cajaActiva = recientes.find((c) => c.estado === "en_progreso") ?? null;
  const ultimaCaja = recientes[0] ?? null;

  const pestañas: { id: Vista; texto: string }[] = [
    { id: "hoy", texto: "Jornada de hoy" },
    { id: "historial", texto: "Historial" },
    { id: "informe", texto: "Informe" },
    ...(conExpedientes ? [{ id: "expedientes" as const, texto: "Expedientes" }] : []),
    { id: "base", texto: "Base" },
  ];

  return (
    <div className="wrap">
      <Encabezado usuario={usuario} detalle={usuario.rol} onPerfil={() => setEditandoPerfil(true)} onSalir={onSalir} />

      {esSabado(hoyStr()) && vista !== "informe" && (
        <div className="aviso">
          <span>Hoy es sábado: es día de enviar el informe semanal al director.</span>
          <button className="btn-primary btn-sm" onClick={() => setVista("informe")}>Generar informe</button>
        </div>
      )}

      <StatTiles cajas={cajas} cajaActiva={cajaActiva} />
      <AvanceGrupos cedula={usuario.cedula} cajas={cajas} metas={metas} equipo={equipo} />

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
        <HoyPanel
          usuario={usuario}
          cajaActiva={cajaActiva}
          registroHoy={registroHoy}
          ultimaCaja={ultimaCaja}
          companeros={equipo.todos.filter((m) => m.id !== equipo.yo?.id)}
        />
      )}
      {vista === "historial" && (
        <Historial
          cedula={usuario.cedula}
          cajas={cajas}
          companeros={equipo.todos.filter((m) => m.id !== equipo.yo?.id)}
        />
      )}
      <Suspense fallback={<Cargando />}>
      {vista === "informe" && <Informe usuario={usuario} cajas={cajas} metas={metas} equipo={equipo} />}
      {vista === "expedientes" && conExpedientes && <Expedientes cedula={usuario.cedula} nombre={usuario.nombre} idPublico={usuario.idPublico} cajas={cajas} />}
      {vista === "base" && (
        <BaseExpedientes autor={{ cedula: usuario.cedula, nombre: usuario.nombre, idPublico: usuario.idPublico }} asignacion={asignacion} />
      )}
      </Suspense>
      {editandoPerfil && (
        <Perfil
          usuario={usuario}
          firma={equipo.miFirma}
          onCerrar={() => setEditandoPerfil(false)}
          onGuardado={(u) => onUsuario(u)}
        />
      )}
    </div>
  );
}

