// Etiqueta del estado de una caja.

import type { EstadoCaja } from "@bitacora/core";

// Etiqueta de color: "En curso" (amarillo) o "Terminada" (verde).
export function EstadoPill({ estado }: { estado: EstadoCaja }) {
  return estado === "terminada" ? (
    <span className="pill done"><span className="pill-dot" />Terminada</span>
  ) : (
    <span className="pill progress"><span className="pill-dot" />En curso</span>
  );
}
