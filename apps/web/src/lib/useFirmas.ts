import { useEffect, useState } from "react";
import { escucharFirma } from "./repo";

// Trae las firmas de las personas indicadas (por su id publico) y las
// devuelve en un mapa id -> imagen. Se usa en el informe y en el perfil.
export function useFirmas(ids: string[]): Map<string, string> {
  const [firmas, setFirmas] = useState<Map<string, string>>(new Map());
  const clave = [...new Set(ids.filter(Boolean))].sort().join(",");

  useEffect(() => {
    const lista = clave ? clave.split(",") : [];
    const paradas = lista.map((id) =>
      escucharFirma(id, (png) =>
        setFirmas((previas) => {
          const nuevas = new Map(previas);
          if (png) nuevas.set(id, png);
          else nuevas.delete(id);
          return nuevas;
        }),
      ),
    );
    return () => paradas.forEach((parar) => parar());
  }, [clave]);

  return firmas;
}
