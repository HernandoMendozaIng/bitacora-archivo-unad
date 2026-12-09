// Encabezado comun de todas las pantallas.

import type { Usuario } from "@bitacora/core";
import { useModo } from "../lib/modo";
import { BotonTema } from "./BotonTema";
import { MARCA } from "../demo";

const NOMBRE_MODO = { monitor: "modo monitor", ryc: "modo Registro y Control", director: "modo director" };

interface Props {
  usuario: Usuario;
  // Lo que se lee debajo del nombre: la tipologia del monitor o el panel.
  detalle: string;
  titulo?: string;
  onPerfil: () => void;
  onSalir: () => void;
}

// Titulo de la pantalla y, a la derecha, quien entro con Perfil y Salir.
export function Encabezado({ usuario, detalle, titulo = "Bitácora de Archivo", onPerfil, onSalir }: Props) {
  const { modo, puedeCambiar } = useModo();
  return (
    <header className="app-header">
      <div className="titulo">
        <div className="eyebrow">{MARCA}</div>
        <h1>{titulo}</h1>
      </div>
      <div className="usuario-chip">
        <div className="avatar" aria-hidden>{iniciales(usuario.nombre)}</div>
        <div className="datos">
          <span className="nombre">{usuario.nombre}</span>
          <span className="rol">{puedeCambiar ? `Desarrollador · ${NOMBRE_MODO[modo]}` : detalle}</span>
        </div>
        <BotonTema />
        <button className="btn-text btn-sm" onClick={onPerfil}>Perfil</button>
        <button className="btn-text btn-sm" onClick={onSalir}>Salir</button>
      </div>
    </header>
  );
}

function iniciales(nombre: string) {
  const partes = nombre.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? "") + (partes[1]?.[0] ?? "")).toUpperCase();
}
