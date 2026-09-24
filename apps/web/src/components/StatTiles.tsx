import type { Caja } from "@bitacora/core";
import { formatoCorto, totalesHistoricos } from "@bitacora/core";

interface Props {
  cajas: Caja[];
  cajaActiva: Caja | null;
}

export function StatTiles({ cajas, cajaActiva }: Props) {
  const { totalCarpetas, totalCajas } = totalesHistoricos(cajas);
  return (
    <div className="stats">
      <div className="stat">
        <div className="label">Carpetas culminadas</div>
        <div className="value num">{totalCarpetas}</div>
      </div>
      <div className="stat">
        <div className="label">Cajas culminadas</div>
        <div className="value num">{totalCajas}</div>
      </div>
      <div className="stat">
        <div className="label">Caja en curso</div>
        <div className="value num">{cajaActiva ? cajaActiva.numero : "—"}</div>
        <div className="sub">
          {cajaActiva ? `${cajaActiva.carpetas} carpetas · desde ${formatoCorto(cajaActiva.fechaInicio)}` : "Ninguna abierta"}
        </div>
      </div>
    </div>
  );
}
