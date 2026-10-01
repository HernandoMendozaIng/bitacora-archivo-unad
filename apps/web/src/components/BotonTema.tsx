// Boton para cambiar entre tema claro, oscuro y automatico.

import { useState } from "react";
import { aplicarTema, siguienteTema, temaGuardado, type Tema } from "../lib/tema";

const NOMBRE: Record<Tema, string> = { auto: "Automático", claro: "Claro", oscuro: "Oscuro" };

export function BotonTema() {
  const [tema, setTema] = useState<Tema>(temaGuardado);
  const siguiente = siguienteTema(tema);
  return (
    <button
      type="button"
      className="btn-text btn-sm boton-tema"
      onClick={() => { aplicarTema(siguiente); setTema(siguiente); }}
      aria-label={`Tema: ${NOMBRE[tema]}. Cambiar a ${NOMBRE[siguiente]}`}
      title={`Tema: ${NOMBRE[tema]} (clic para ${NOMBRE[siguiente].toLowerCase()})`}
    >
      <Icono tema={tema} />
      <span className="boton-tema-texto">{NOMBRE[tema]}</span>
    </button>
  );
}

// Sol (claro), luna (oscuro) o medio circulo (automatico, segun el equipo).
function Icono({ tema }: { tema: Tema }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5">
      {tema === "claro" && (
        <>
          <circle cx="8" cy="8" r="3" />
          <path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.4 1.4M11.6 11.6L13 13M3 13l1.4-1.4M11.6 4.4L13 3" strokeLinecap="round" />
        </>
      )}
      {tema === "oscuro" && <path d="M13 9.5A5.5 5.5 0 0 1 6.5 3a5.5 5.5 0 1 0 6.5 6.5z" strokeLinejoin="round" />}
      {tema === "auto" && (
        <>
          <circle cx="8" cy="8" r="6" />
          <path d="M8 2a6 6 0 0 1 0 12z" fill="currentColor" stroke="none" />
        </>
      )}
    </svg>
  );
}
