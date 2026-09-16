import type { Caja } from "@bitacora/core";
import { totalesHistoricos } from "@bitacora/core";

interface Props {
  cajas: Caja[];
  cajaActiva: Caja | null;
}

export function StatTiles({ cajas, cajaActiva }: Props) {
  const { totalCarpetas, totalCajas } = totalesHistoricos(cajas);
  return (
    <div className="stats">
      <div className="stat">
        <div className="label">Carpetas completadas</div>
        <div className="value num">{totalCarpetas}</div>
      </div>
      <div className="stat">
        <div className="label">Cajas completadas</div>
        <div className="value num">{totalCajas}</div>
      </div>
      <div className="stat">
        <div className="label">Caja actual</div>
        <div className="value num">{cajaActiva ? `Caja ${cajaActiva.numero}` : "Ninguna"}</div>
      </div>
    </div>
  );
}
