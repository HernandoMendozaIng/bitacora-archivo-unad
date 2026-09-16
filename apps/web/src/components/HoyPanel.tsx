import { useState } from "react";
import type { Caja, RegistroDiario, Usuario } from "@bitacora/core";
import { diasEntreInclusive, formatoCorto, formatoLargo, hoyStr } from "@bitacora/core";
import { CajaForm, type ValoresCaja } from "./CajaForm";
import {
  corregirRegistroHoy,
  iniciarCaja,
  registrarMisma,
  terminarCaja,
} from "../lib/repo";

interface Props {
  usuario: Usuario;
  cajaActiva: Caja | null;
  registroHoy: RegistroDiario | null;
  ultimaCaja: Caja | null;
}

export function HoyPanel({ usuario, cajaActiva, registroHoy, ultimaCaja }: Props) {
  const hoy = hoyStr();
  const [mostrarSiguiente, setMostrarSiguiente] = useState(false);

  if (registroHoy && registroHoy.fecha === hoy) {
    const texto = registroHoy.estadoDia === "terminada"
      ? `terminaste la caja ${registroHoy.cajaNumero} (${registroHoy.carpetas} carpetas)` +
        (registroHoy.siguienteNumero ? ` e iniciaste la caja ${registroHoy.siguienteNumero} (${registroHoy.siguienteCarpetas} carpetas)` : "")
      : `sigues en la caja ${registroHoy.cajaNumero} (${registroHoy.carpetas} carpetas)`;
    return (
      <div className="ficha">
        <div className="hint" style={{ marginBottom: 14 }}>{capitalizar(formatoLargo(hoy))}</div>
        <div>Registro de hoy: {texto}.</div>
        <div className="field-row" style={{ marginTop: 20 }}>
          <button className="btn-text" onClick={() => corregirRegistroHoy(usuario.cedula, registroHoy)}>
            Corregir registro de hoy
          </button>
        </div>
      </div>
    );
  }

  if (cajaActiva) {
    const dias = diasEntreInclusive(cajaActiva.fechaInicio, hoy);
    return (
      <div className="ficha">
        <div className="hint" style={{ marginBottom: 14 }}>{capitalizar(formatoLargo(hoy))}</div>
        <div className="ficha-row">
          <div className="box-id num">Caja {cajaActiva.numero}</div>
          <span className="pill progress"><span className="pill-dot" />en curso</span>
        </div>
        <div className="ficha-row" style={{ marginTop: 14 }}>
          <div className="box-meta"><span className="k">Carpetas</span><span className="v num">{cajaActiva.carpetas}</span></div>
          <div className="box-meta"><span className="k">Inicio</span><span className="v num">{formatoCorto(cajaActiva.fechaInicio)}</span></div>
          <div className="box-meta"><span className="k">Día</span><span className="v num">{dias}</span></div>
        </div>
        {!mostrarSiguiente ? (
          <div className="field-row" style={{ marginTop: 20 }}>
            <button className="btn-primary" onClick={() => registrarMisma(usuario.cedula, cajaActiva)}>
              Sigo en esta caja
            </button>
            <button className="btn-secondary" onClick={() => setMostrarSiguiente(true)}>
              Terminé esta caja hoy
            </button>
          </div>
        ) : (
          <div style={{ marginTop: 18, paddingTop: 18, borderTop: "1px solid var(--line)" }}>
            <div className="hint" style={{ marginBottom: 10 }}>
              Vas a marcar la caja {cajaActiva.numero} como terminada ({cajaActiva.carpetas} carpetas).
              ¿Empezaste otra caja hoy?
            </div>
            <CajaForm
              numeroOpcional
              textoBoton="Confirmar"
              valoresIniciales={{
                anioDocumentos: cajaActiva.anioDocumentos,
                clasificacion: cajaActiva.clasificacion ?? "INACTIVA",
              }}
              onCancelar={() => setMostrarSiguiente(false)}
              onEnviar={(valores: ValoresCaja) => {
                const siguiente = valores.numero
                  ? {
                      numero: valores.numero,
                      carpetas: valores.carpetas,
                      monitorCedula: usuario.cedula,
                      anioDocumentos: valores.anioDocumentos,
                      clasificacion: valores.clasificacion,
                    }
                  : null;
                terminarCaja(usuario.cedula, cajaActiva, siguiente);
                setMostrarSiguiente(false);
              }}
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="ficha">
      <div className="hint" style={{ marginBottom: 14 }}>{capitalizar(formatoLargo(hoy))}</div>
      <div className="hint" style={{ marginBottom: 14 }}>No hay una caja activa. Registra la que vas a comenzar hoy.</div>
      <CajaForm
        textoBoton="Iniciar caja"
        valoresIniciales={{
          anioDocumentos: ultimaCaja?.anioDocumentos ?? null,
          clasificacion: ultimaCaja?.clasificacion ?? "INACTIVA",
        }}
        onEnviar={(valores: ValoresCaja) => {
          iniciarCaja(
            {
              numero: valores.numero,
              carpetas: valores.carpetas,
              monitorCedula: usuario.cedula,
              anioDocumentos: valores.anioDocumentos,
              clasificacion: valores.clasificacion,
            },
            hoy,
            "inicio",
          );
        }}
      />
    </div>
  );
}

function capitalizar(texto: string) {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
