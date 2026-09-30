// Pestaña "Jornada de hoy" del monitor.

import { useState } from "react";
import type { Caja, MonitorPublico, RegistroDiario, Usuario } from "@bitacora/core";
import { diasEntreInclusive, formatoCorto, formatoLargo, hoyStr, mayuscula } from "@bitacora/core";
import { CajaForm, type ValoresCaja } from "./CajaForm";
import { EstadoPill } from "./EstadoPill";
import {
  corregirRegistroHoy,
  iniciarCaja,
  mensajeError,
  registrarMisma,
  terminarCaja,
} from "../lib/repo";

interface Props {
  usuario: Usuario;
  cajaActiva: Caja | null;
  registroHoy: RegistroDiario | null;
  ultimaCaja: Caja | null;
  companeros: MonitorPublico[];
}

// Segun el momento del dia muestra: el registro ya hecho, la caja en curso
// con sus botones, o el formulario para abrir una caja.
export function HoyPanel({ usuario, cajaActiva, registroHoy, ultimaCaja, companeros }: Props) {
  const hoy = hoyStr();
  const [mostrarSiguiente, setMostrarSiguiente] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");

  // Los botones sueltos (sigo en la caja, corregir) no pasan por CajaForm,
  // asi que aqui les doy el mismo trato: bloquear mientras guarda y avisar
  // si fallo, en vez de dejar al monitor creyendo que quedo registrado.
  async function ejecutar(accion: () => Promise<void>) {
    if (ocupado) return;
    setError("");
    setOcupado(true);
    try {
      await accion();
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setOcupado(false);
    }
  }

  const encabezado = (
    <div className="card-head">
      <h2>Jornada de hoy</h2>
      <span className="fecha-hoy">{mayuscula(formatoLargo(hoy))}</span>
    </div>
  );
  const avisoError = error && <div className="error-msg" style={{ marginTop: 16 }}>{error}</div>;

  if (registroHoy && registroHoy.fecha === hoy) {
    const texto = registroHoy.estadoDia === "terminada"
      ? `Terminaste la caja ${registroHoy.cajaNumero} (${registroHoy.carpetas} carpetas)` +
        (registroHoy.siguienteNumero ? ` e iniciaste la caja ${registroHoy.siguienteNumero} (${registroHoy.siguienteCarpetas} carpetas).` : ".")
      : registroHoy.estadoDia === "inicio"
        ? `Iniciaste la caja ${registroHoy.cajaNumero} (${registroHoy.carpetas} carpetas).`
        : `Seguiste en la caja ${registroHoy.cajaNumero} (${registroHoy.carpetas} carpetas).`;
    return (
      <section className="card">
        {encabezado}
        <div className="registro-hecho">
          <div className="check" aria-hidden>✓</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <strong>Registro del día guardado</strong>
            <span style={{ color: "var(--ink-soft)" }}>{texto}</span>
            <div style={{ marginTop: 6 }}>
              <button
                className="btn-text"
                style={{ paddingInline: 0 }}
                disabled={ocupado}
                onClick={() => ejecutar(() => corregirRegistroHoy(usuario.cedula, registroHoy))}
              >
                Corregir registro de hoy
              </button>
            </div>
          </div>
        </div>
        {avisoError}
      </section>
    );
  }

  if (cajaActiva) {
    const dias = diasEntreInclusive(cajaActiva.fechaInicio, hoy);
    return (
      <section className="card">
        {encabezado}
        <div className="caja-actual">
          <div className="caja-titulo">
            <div className="box-id num">Caja {cajaActiva.numero}</div>
            <EstadoPill estado="en_progreso" />
          </div>
          <div className="metas">
            <div className="meta"><span className="k">Carpetas</span><span className="v num">{cajaActiva.carpetas}</span></div>
            <div className="meta"><span className="k">Inicio</span><span className="v num">{formatoCorto(cajaActiva.fechaInicio)}</span></div>
            <div className="meta"><span className="k">Días de trabajo</span><span className="v num">{dias}</span></div>
          </div>
          {!mostrarSiguiente ? (
            <div className="acciones">
              <button
                className="btn-primary"
                disabled={ocupado}
                onClick={() => ejecutar(() => registrarMisma(usuario.cedula, cajaActiva))}
              >
                Sigo en esta caja
              </button>
              <button className="btn-secondary" disabled={ocupado} onClick={() => setMostrarSiguiente(true)}>
                Terminé esta caja hoy
              </button>
            </div>
          ) : (
            <div>
              <hr className="separador" style={{ marginTop: 0 }} />
              <p style={{ margin: "0 0 16px", color: "var(--ink-soft)" }}>
                Vas a marcar la caja <strong>{cajaActiva.numero}</strong> como terminada ({cajaActiva.carpetas} carpetas).
                Si ya empezaste otra, regístrala aquí; si no, deja el número vacío.
              </p>
              <CajaForm
                numeroOpcional
                companeros={companeros}
                textoBoton="Confirmar cierre"
                valoresIniciales={{
                  anioDocumentos: cajaActiva.anioDocumentos,
                  clasificacion: cajaActiva.clasificacion ?? "INACTIVA",
                }}
                onCancelar={() => setMostrarSiguiente(false)}
                onEnviar={async (valores: ValoresCaja) => {
                  const siguiente = valores.numero
                    ? {
                        numero: valores.numero,
                        carpetas: valores.carpetas,
                        monitorCedula: usuario.cedula,
                        anioDocumentos: valores.anioDocumentos,
                        clasificacion: valores.clasificacion,
                        compartidaCon: valores.compartidaCon,
                      }
                    : null;
                  await terminarCaja(usuario.cedula, cajaActiva, siguiente);
                  setMostrarSiguiente(false);
                }}
              />
            </div>
          )}
        </div>
        {avisoError}
      </section>
    );
  }

  return (
    <section className="card">
      {encabezado}
      <p style={{ margin: "0 0 18px", color: "var(--ink-soft)" }}>
        No tienes una caja en curso. Registra la que vas a comenzar hoy.
      </p>
      <CajaForm
        textoBoton="Iniciar caja"
        companeros={companeros}
        valoresIniciales={{
          anioDocumentos: ultimaCaja?.anioDocumentos ?? null,
          clasificacion: ultimaCaja?.clasificacion ?? "INACTIVA",
        }}
        onEnviar={(valores: ValoresCaja) =>
          iniciarCaja(
            {
              numero: valores.numero,
              carpetas: valores.carpetas,
              monitorCedula: usuario.cedula,
              anioDocumentos: valores.anioDocumentos,
              clasificacion: valores.clasificacion,
              compartidaCon: valores.compartidaCon,
            },
            hoy,
          )
        }
      />
    </section>
  );
}
