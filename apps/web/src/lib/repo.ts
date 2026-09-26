import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  runTransaction,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import type { Caja, MetaAnio, MetasPorAnio, RegistroDiario } from "@bitacora/core";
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
function metasCol(cedula: string) {
  return collection(db, "usuarios", cedula, "metas");
}
function metaDoc(cedula: string, anio: number) {
  return doc(db, "usuarios", cedula, "metas", String(anio));
}

// El numero de caja es el id del documento, asi que registrar otra vez un
// numero que ya existe pisaria la caja vieja sin avisar. Mejor frenar y
// que el monitor revise el numero.
export class CajaDuplicadaError extends Error {
  constructor(numero: string) {
    super(`La caja ${numero} ya está registrada. Revisa el número o edítala en el historial.`);
    this.name = "CajaDuplicadaError";
  }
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

export function escucharMetas(
  cedula: string,
  onCambio: (metas: MetasPorAnio) => void,
): Unsubscribe {
  return onSnapshot(metasCol(cedula), (snap) => {
    const metas: MetasPorAnio = {};
    for (const d of snap.docs) {
      const meta = d.data() as MetaAnio;
      metas[meta.anio] = meta.cajas;
    }
    onCambio(metas);
  });
}

// Una meta por vigencia, con el año como id: volver a guardarla la
// corrige, y borrarla deja el año otra vez "sin definir".
export async function guardarMeta(cedula: string, anio: number, cajas: number) {
  const meta: MetaAnio = { anio, cajas };
  await setDoc(metaDoc(cedula, anio), meta);
}

export async function borrarMeta(cedula: string, anio: number) {
  await deleteDoc(metaDoc(cedula, anio));
}

export interface DatosNuevaCaja {
  numero: string;
  carpetas: number;
  monitorCedula: string;
  anioDocumentos: number | null;
  clasificacion: string | null;
}

function nuevaCaja(datos: DatosNuevaCaja, fecha: string): Caja {
  return {
    numero: datos.numero,
    carpetas: datos.carpetas,
    fechaInicio: fecha,
    fechaFin: null,
    estado: "en_progreso",
    monitorCedula: datos.monitorCedula,
    anioDocumentos: datos.anioDocumentos,
    clasificacion: datos.clasificacion,
  };
}

// Caja y registro del dia van en la misma transaccion: o quedan los dos o
// ninguno, para que un corte de internet no deje la caja sin su registro.
export async function iniciarCaja(datos: DatosNuevaCaja, fecha: string) {
  const ref = cajaDoc(datos.monitorCedula, datos.numero);
  await runTransaction(db, async (tx) => {
    if ((await tx.get(ref)).exists()) throw new CajaDuplicadaError(datos.numero);
    tx.set(ref, nuevaCaja(datos, fecha));
    const registro: RegistroDiario = {
      fecha,
      cajaNumero: datos.numero,
      carpetas: datos.carpetas,
      estadoDia: "inicio",
    };
    tx.set(registroDoc(datos.monitorCedula, fecha), registro);
  });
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
  await runTransaction(db, async (tx) => {
    const refSiguiente = siguiente ? cajaDoc(cedula, siguiente.numero) : null;
    if (siguiente && refSiguiente && (await tx.get(refSiguiente)).exists()) {
      throw new CajaDuplicadaError(siguiente.numero);
    }

    tx.update(cajaDoc(cedula, caja.numero), { estado: "terminada", fechaFin: fecha });

    const registro: RegistroDiario = {
      fecha,
      cajaNumero: caja.numero,
      carpetas: caja.carpetas,
      estadoDia: "terminada",
    };
    if (siguiente && refSiguiente) {
      tx.set(refSiguiente, nuevaCaja({ ...siguiente, monitorCedula: cedula }, fecha));
      registro.siguienteNumero = siguiente.numero;
      registro.siguienteCarpetas = siguiente.carpetas;
    }
    tx.set(registroDoc(cedula, fecha), registro);
  });
}

// Si me equivoco marcando el cierre del dia, esto deshace exactamente lo
// que "terminarCaja" hizo: reabre la caja y, si alcance a crear la
// siguiente por error, la borra tambien.
export async function corregirRegistroHoy(cedula: string, registro: RegistroDiario) {
  const batch = writeBatch(db);
  if (registro.estadoDia === "terminada") {
    batch.update(cajaDoc(cedula, registro.cajaNumero), {
      estado: "en_progreso",
      fechaFin: null,
    });
    if (registro.siguienteNumero) {
      batch.delete(cajaDoc(cedula, registro.siguienteNumero));
    }
  }
  batch.delete(registroDoc(cedula, registro.fecha));
  await batch.commit();
}

export async function actualizarCaja(cedula: string, numero: string, cambios: Partial<Caja>) {
  await updateDoc(cajaDoc(cedula, numero), cambios);
}

export async function eliminarCaja(cedula: string, numero: string) {
  await deleteDoc(cajaDoc(cedula, numero));
}

export function mensajeError(e: unknown): string {
  if (e instanceof CajaDuplicadaError) return e.message;
  return "No se pudo guardar. Revisa tu conexión e intenta de nuevo.";
}
