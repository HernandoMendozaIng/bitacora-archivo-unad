import { useState } from "react";
import type { Usuario } from "@bitacora/core";
import { NOMBRE_ACCESO } from "@bitacora/core";
import type { Sesion } from "../lib/cuentas";
import { Encabezado } from "./Encabezado";
import { Monitoreo } from "./Monitoreo";
import { Perfil } from "./Perfil";

interface Props {
  sesion: Sesion;
  onSalir: () => void;
  onUsuario: (u: Usuario) => void;
}

// El Director solo mira: el avance de los monitores y las metricas.
export function PanelDirector({ sesion, onSalir, onUsuario }: Props) {
  const [perfil, setPerfil] = useState(false);
  return (
    <div className="wrap">
      <Encabezado
        usuario={sesion.usuario}
        detalle={NOMBRE_ACCESO.director}
        titulo="Monitoreo del archivo"
        onPerfil={() => setPerfil(true)}
        onSalir={onSalir}
      />
      <Monitoreo />
      {perfil && <Perfil usuario={sesion.usuario} firma={undefined} onCerrar={() => setPerfil(false)} onGuardado={onUsuario} />}
    </div>
  );
}
