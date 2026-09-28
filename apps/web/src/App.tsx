import { useEffect, useState } from "react";
import type { Caja, Meta, RegistroDiario, Usuario } from "@bitacora/core";
import { esSabado, hoyStr } from "@bitacora/core";
import { Login } from "./components/Login";
import { StatTiles } from "./components/StatTiles";
import { AvanceGrupos } from "./components/AvanceGrupos";
import { Perfil } from "./components/Perfil";
import { HoyPanel } from "./components/HoyPanel";
import { Historial } from "./components/Historial";
import { Informe } from "./components/Informe";
import { Expedientes } from "./components/Expedientes";
import { cedulaGuardada, cerrarSesion, buscarUsuario } from "./lib/sesion";
import { entrarAnonimo } from "./firebase";
import { asignarIdPublico, escucharCajas, escucharMetas, escucharRegistroHoy } from "./lib/repo";
import { nuevoIdPublico, tieneExpedientes } from "./lib/firma";
import { useEquipo } from "./lib/useEquipo";

type Vista = "hoy" | "historial" | "informe" | "expedientes";

export default function App() {
  const [usuario, setUsuario] = useState<Usuario | null | "cargando">("cargando");
  const [cajas, setCajas] = useState<Caja[]>([]);
  const [metas, setMetas] = useState<Meta[]>([]);
  const [cargado, setCargado] = useState({ cajas: false, metas: false });
  const [registroHoy, setRegistroHoy] = useState<RegistroDiario | null>(null);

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

  // Me suscribo por cedula, no por el objeto usuario: asi asignarle el id
  // publico o cambiar la tipologia no corta y reabre las escuchas.
  const cedula = usuario && usuario !== "cargando" ? usuario.cedula : null;
  useEffect(() => {
    if (!cedula) return;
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
  useEffect(() => {
    if (!usuario || usuario === "cargando" || usuario.idPublico) return;
    const idPublico = nuevoIdPublico();
    asignarIdPublico(usuario.cedula, idPublico)
      .then(() => setUsuario({ ...usuario, idPublico }))
      .catch(() => {});
  }, [usuario]);

  if (usuario === "cargando") return <div className="cargando">Cargando…</div>;
  if (!usuario) return <Login onIngreso={setUsuario} />;
  return (
    <Tablero
      usuario={usuario}
      cajas={cajas}
      metas={metas}
      datosListos={cargado.cajas && cargado.metas}
      registroHoy={registroHoy}
      onUsuario={setUsuario}
    />
  );
}

interface PropsTablero {
  usuario: Usuario;
  cajas: Caja[];
  metas: Meta[];
  datosListos: boolean;
  registroHoy: RegistroDiario | null;
  onUsuario: (u: Usuario | null) => void;
}

// Separado de App para poder usar el hook del equipo, que necesita un
// usuario ya cargado.
function Tablero({ usuario, cajas, metas, datosListos, registroHoy, onUsuario }: PropsTablero) {
  const [vista, setVista] = useState<Vista>("hoy");
  const [editandoPerfil, setEditandoPerfil] = useState(false);
  const [conExpedientes, setConExpedientes] = useState(false);
  useEffect(() => {
    tieneExpedientes(usuario.cedula).then(setConExpedientes).catch(() => {});
  }, [usuario.cedula]);
  const equipo = useEquipo(usuario, cajas, metas, datosListos);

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
          <button className="btn-text btn-sm" onClick={() => setEditandoPerfil(true)}>
            Perfil
          </button>
          <button className="btn-text btn-sm" onClick={() => { cerrarSesion(); onUsuario(null); }}>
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
      {vista === "informe" && <Informe usuario={usuario} cajas={cajas} metas={metas} equipo={equipo} />}
      {vista === "expedientes" && conExpedientes && <Expedientes cedula={usuario.cedula} cajas={cajas} />}
      {editandoPerfil && (
        <Perfil
          usuario={usuario}
          firma={usuario.idPublico ? equipo.firmas.get(usuario.idPublico) ?? null : null}
          onCerrar={() => setEditandoPerfil(false)}
          onGuardado={(u) => onUsuario(u)}
        />
      )}
    </div>
  );
}

function iniciales(nombre: string) {
  const partes = nombre.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? "") + (partes[1]?.[0] ?? "")).toUpperCase();
}
