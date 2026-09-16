import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from "firebase/firestore";
import type { Caja, RegistroDiario } from "@bitacora/core";
import { hoyStr } from "@bitacora/core";
import { db } from "../firebase";

// Todo queda debajo de "usuarios/{cedula}" -cada monitor ve solo sus
// propias cajas. Si algun dia el director quiere ver el archivo de todos
// juntos, esa es la coleccion por la que habria que empezar a consultar.
function cajasCol(cedula: string) {
  return collection(db, "usuarios", cedula, "cajas");
}
function cajaDoc(cedula: string, numero: string) {
  return doc(db, "usuarios", cedula, "cajas", numero);
}
function registroDoc(cedula: string, fecha: string) {
  return doc(db, "usuarios", cedula, "registros", fecha);
}

export function escucharCajas(
  cedula: string,
  onCambio: (cajas: Caja[]) => void,
): Unsubscribe {
  return onSnapshot(cajasCol(cedula), (snap) => {
    onCambio(snap.docs.map((d) => d.data() as Caja));
  });
}

export function escucharRegistroHoy(
  cedula: string,
  onCambio: (registro: RegistroDiario | null) => void,
): Unsubscribe {
  return onSnapshot(registroDoc(cedula, hoyStr()), (snap) => {
    onCambio(snap.exists() ? (snap.data() as RegistroDiario) : null);
  });
}

export interface DatosNuevaCaja {
  numero: string;
  carpetas: number;
  monitorCedula: string;
  anioDocumentos: number | null;
  clasificacion: string | null;
}

export async function iniciarCaja(datos: DatosNuevaCaja, fecha: string, accion: "inicio") {
  const caja: Caja = {
    numero: datos.numero,
    carpetas: datos.carpetas,
    fechaInicio: fecha,
    fechaFin: null,
    estado: "en_progreso",
    monitorCedula: datos.monitorCedula,
    anioDocumentos: datos.anioDocumentos,
    clasificacion: datos.clasificacion,
  };
  await setDoc(cajaDoc(datos.monitorCedula, datos.numero), caja);
  const registro: RegistroDiario = {
    fecha,
    cajaNumero: datos.numero,
    carpetas: datos.carpetas,
    estadoDia: accion,
  };
  await setDoc(registroDoc(datos.monitorCedula, fecha), registro);
}

export async function registrarMisma(cedula: string, caja: Caja) {
  const fecha = hoyStr();
  const registro: RegistroDiario = {
    fecha,
    cajaNumero: caja.numero,
    carpetas: caja.carpetas,
    estadoDia: "misma",
  };
  await setDoc(registroDoc(cedula, fecha), registro);
}

export async function terminarCaja(
  cedula: string,
  caja: Caja,
  siguiente: DatosNuevaCaja | null,
) {
  const fecha = hoyStr();
  await updateDoc(cajaDoc(cedula, caja.numero), { estado: "terminada", fechaFin: fecha });

  const registro: RegistroDiario = {
    fecha,
    cajaNumero: caja.numero,
    carpetas: caja.carpetas,
    estadoDia: "terminada",
  };
  if (siguiente) {
    const cajaSiguiente: Caja = {
      numero: siguiente.numero,
      carpetas: siguiente.carpetas,
      fechaInicio: fecha,
      fechaFin: null,
      estado: "en_progreso",
      monitorCedula: cedula,
      anioDocumentos: siguiente.anioDocumentos,
      clasificacion: siguiente.clasificacion,
    };
    await setDoc(cajaDoc(cedula, siguiente.numero), cajaSiguiente);
    registro.siguienteNumero = siguiente.numero;
    registro.siguienteCarpetas = siguiente.carpetas;
  }
  await setDoc(registroDoc(cedula, fecha), registro);
}

// Si me equivoco marcando el cierre del dia, esto deshace exactamente lo
// que "terminarCaja" hizo: reabre la caja y, si alcance a crear la
// siguiente por error, la borra tambien.
export async function corregirRegistroHoy(cedula: string, registro: RegistroDiario) {
  if (registro.estadoDia === "terminada") {
    await updateDoc(cajaDoc(cedula, registro.cajaNumero), {
      estado: "en_progreso",
      fechaFin: null,
    });
    if (registro.siguienteNumero) {
      await deleteDoc(cajaDoc(cedula, registro.siguienteNumero));
    }
  }
  await deleteDoc(registroDoc(cedula, registro.fecha));
}

export async function actualizarCaja(cedula: string, numero: string, cambios: Partial<Caja>) {
  await updateDoc(cajaDoc(cedula, numero), cambios);
}

export async function eliminarCaja(cedula: string, numero: string) {
  await deleteDoc(cajaDoc(cedula, numero));
}
