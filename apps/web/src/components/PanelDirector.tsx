import { useState } from "react";
import type { Usuario } from "@bitacora/core";
import { NOMBRE_ACCESO } from "@bitacora/core";
import type { Sesion } from "../lib/cuentas";
import { Encabezado } from "./Encabezado";
import { Monitoreo } from "./Monitoreo";
import { Inicio } from "./Inicio";
import { BaseExpedientes } from "./BaseExpedientes";
import { Perfil } from "./Perfil";

interface Props {
  sesion: Sesion;
  onSalir: () => void;
  onUsuario: (u: Usuario) => void;
}

// El Director solo mira: el avance de los monitores, las metricas y la
// base (que puede exportar en formato RegistroDoc).
export function PanelDirector({ sesion, onSalir, onUsuario }: Props) {
  const [perfil, setPerfil] = useState(false);
  const [vista, setVista] = useState<"inicio" | "monitoreo" | "base">("inicio");
  return (
    <div className="wrap">
      <Encabezado
        usuario={sesion.usuario}
        detalle={NOMBRE_ACCESO.director}
        titulo="Monitoreo del archivo"
        onPerfil={() => setPerfil(true)}
        onSalir={onSalir}
      />
      <nav className="tabs" role="tablist" aria-label="Secciones">
        <button role="tab" className="tab" aria-selected={vista === "inicio"} onClick={() => setVista("inicio")}>Inicio</button>
        <button role="tab" className="tab" aria-selected={vista === "monitoreo"} onClick={() => setVista("monitoreo")}>Monitoreo</button>
        <button role="tab" className="tab" aria-selected={vista === "base"} onClick={() => setVista("base")}>Base</button>
      </nav>
      {vista === "inicio" && <Inicio />}
      {vista === "monitoreo" && <Monitoreo />}
      {vista === "base" && (
        <BaseExpedientes autor={{ cedula: sesion.cuenta.cedula, nombre: sesion.usuario.nombre }} puedeExportar />
      )}
      {perfil && <Perfil usuario={sesion.usuario} firma={undefined} onCerrar={() => setPerfil(false)} onGuardado={onUsuario} />}
    </div>
  );
}
