import { collection, deleteDoc, doc, onSnapshot, setDoc, type Unsubscribe } from "firebase/firestore";
import type { Asignacion, Clasificacion, Meta } from "@bitacora/core";
import { db } from "../firebase";

// Lo que RyC reparte: que puede editar cada monitor en la base, cuantas
// cajas se esperan por vigencia y clasificacion, y la meta de cada monitor.

export interface Planeacion {
  vigencia: number;
  clasificacion: Clasificacion;
  cajas: number;
}

export function escucharAsignaciones(onCambio: (a: Asignacion[]) => void): Unsubscribe {
  return onSnapshot(collection(db, "asignaciones"), (snap) => onCambio(snap.docs.map((d) => d.data() as Asignacion)));
}

export function escucharMiAsignacion(cedula: string, onCambio: (a: Asignacion | null) => void): Unsubscribe {
  return onSnapshot(doc(db, "asignaciones", cedula), (snap) => onCambio(snap.exists() ? (snap.data() as Asignacion) : null));
}

export async function guardarAsignacion(a: Asignacion) {
  await setDoc(doc(db, "asignaciones", a.cedula), a);
}

export function escucharPlaneacion(onCambio: (p: Planeacion[]) => void): Unsubscribe {
  return onSnapshot(collection(db, "planeacion"), (snap) => onCambio(snap.docs.map((d) => d.data() as Planeacion)));
}

export async function guardarPlaneacion(p: Planeacion) {
  await setDoc(doc(db, "planeacion", `${p.vigencia}-${p.clasificacion}`), p);
}

export function escucharMetasDe(cedula: string, onCambio: (m: Meta[]) => void): Unsubscribe {
  return onSnapshot(collection(db, "usuarios", cedula, "metas"), (snap) => onCambio(snap.docs.map((d) => d.data() as Meta)));
}

// Meta que pone RyC: queda marcada y el monitor ya no la puede cambiar.
// Sin cajas (0) se quita, y el monitor vuelve a poder ponerla.
export async function asignarMeta(cedula: string, anio: number, clasificacion: Clasificacion, cajas: number, por: string) {
  const ref = doc(db, "usuarios", cedula, "metas", `${anio}-${clasificacion}`);
  if (cajas > 0) await setDoc(ref, { anio, clasificacion, cajas, asignadaPor: por });
  else await deleteDoc(ref);
}
