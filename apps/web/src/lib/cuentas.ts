import { deleteApp, initializeApp } from "firebase/app";
import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  reauthenticateWithCredential,
  signInAnonymously,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  type User,
} from "firebase/auth";
import { collection, doc, getDoc, getDocs, serverTimestamp, updateDoc, writeBatch, type Unsubscribe } from "firebase/firestore";
import type { Acceso, Cuenta, Usuario } from "@bitacora/core";
import { auth, borrarCacheLocal, conectarAuth, db, escucharConsulta, firebaseConfig } from "../firebase";
import { nuevoIdPublico } from "./firma";

// Ingreso con cedula + PIN. Por dentro cada persona es una cuenta de
// Firebase con un correo que nadie ve ("<cedula>.v1@<proyecto>") y el PIN
// como contraseña. Asi las reglas de seguridad saben quien es quien y el
// log de cambios es confiable, sin pedirle a nadie un correo real.
//
// Las colecciones:
// - accesos/{cedula}: el correo interno de esa cedula (se lee antes de
//   entrar, con una sesion anonima; no se puede listar).
// - cuentas/{uid}: cedula, nombre y acceso (monitor, ryc, director).
// - config/iniciado: existe cuando ya se creo el primer usuario de RyC.

const DOMINIO = `${firebaseConfig.projectId}.firebaseapp.com`;
const correoDe = (cedula: string, version: number) => `${cedula}.v${version}@${DOMINIO}`;

export class IngresoError extends Error {}

// Quien entro: su cuenta (acceso) y su perfil (nombre, tipologia...).
export interface Sesion {
  cuenta: Cuenta;
  usuario: Usuario;
}

async function sesionDe(user: User): Promise<Sesion | null> {
  const cuenta = await getDoc(doc(db, "cuentas", user.uid));
  if (!cuenta.exists()) return null;
  const c = cuenta.data() as Cuenta;
  if (!c.activo) return null;
  const usuario = await getDoc(doc(db, "usuarios", c.cedula));
  return { cuenta: c, usuario: (usuario.data() as Usuario) ?? { cedula: c.cedula, nombre: c.nombre, rol: "", creadoEn: c.creadoEn } };
}

// La sesion queda guardada por Firebase en este navegador: al volver a
// abrir la app se entra directo hasta que se toque "Salir".
export function escucharSesion(onCambio: (sesion: Sesion | null) => void): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (!user || user.isAnonymous) return onCambio(null);
    sesionDe(user).then(onCambio).catch(() => onCambio(null));
  });
}

// Ingreso con cedula + PIN. Lanza IngresoError con un mensaje claro si falla.
export async function ingresar(cedula: string, pin: string): Promise<Sesion> {
  if (!auth.currentUser) await signInAnonymously(auth);
  const acceso = await getDoc(doc(db, "accesos", cedula));
  if (!acceso.exists()) throw new IngresoError("Esa cédula no tiene cuenta. Pídele a Registro y Control que te la cree.");
  try {
    const { user } = await signInWithEmailAndPassword(auth, (acceso.data() as { correo: string }).correo, pin);
    const sesion = await sesionDe(user);
    if (!sesion) {
      await signOut(auth);
      throw new IngresoError("Tu cuenta está desactivada. Habla con Registro y Control.");
    }
    return sesion;
  } catch (e) {
    if (e instanceof IngresoError) throw e;
    const codigo = (e as { code?: string }).code ?? "";
    if (codigo.includes("invalid-credential") || codigo.includes("wrong-password") || codigo.includes("invalid-login")) {
      throw new IngresoError("PIN incorrecto.");
    }
    if (codigo.includes("too-many-requests")) throw new IngresoError("Demasiados intentos. Espera unos minutos.");
    throw new IngresoError("No pude conectar. Revisa tu conexión e intenta de nuevo.");
  }
}

// Salir cierra la sesion, borra lo guardado en el navegador y recarga la
// pagina para empezar limpio en la pantalla de ingreso.
export async function salir() {
  await signOut(auth);
  await borrarCacheLocal().catch(() => {});
  window.location.reload();
}

// Si ya se hizo la configuracion inicial (existe la primera cuenta).
export async function sistemaIniciado(): Promise<boolean> {
  if (!auth.currentUser) await signInAnonymously(auth);
  return (await getDoc(doc(db, "config", "iniciado"))).exists();
}

// Crea la cuenta de Firebase en una instancia aparte de la app, para que
// quien la crea (RyC) no pierda su propia sesion.
async function crearCuentaFirebase(correo: string, pin: string): Promise<string> {
  const temporal = initializeApp(firebaseConfig, `creador-${Date.now()}`);
  try {
    const { user } = await createUserWithEmailAndPassword(conectarAuth(getAuth(temporal)), correo, pin);
    return user.uid;
  } catch (e) {
    const codigo = (e as { code?: string }).code ?? "";
    if (codigo.includes("email-already-in-use")) throw new IngresoError("Ya existe una cuenta con esa cédula.");
    if (codigo.includes("weak-password")) throw new IngresoError("El PIN debe tener 6 dígitos.");
    throw new IngresoError("No se pudo crear la cuenta. Revisa tu conexión e intenta de nuevo.");
  } finally {
    await deleteApp(temporal);
  }
}

// Lo que RyC llena para crear una cuenta.
export interface DatosCuentaNueva {
  cedula: string;
  nombre: string;
  tipologia: string;
  acceso: Acceso;
  pin: string;
}

// Escribe cuenta, acceso y perfil juntos. Si la cedula ya tenia perfil
// (un monitor que venia usando la bitacora), se conservan sus datos y solo
// se le enlaza la cuenta nueva.
async function registrarCuenta(uid: string, correo: string, datos: DatosCuentaNueva, marcarIniciado: boolean) {
  // Una cuenta recien creada puede leer el perfil de su propia cedula (las
  // reglas lo permiten por el correo interno), asi que nunca piso uno que
  // ya existia.
  const perfil = await getDoc(doc(db, "usuarios", datos.cedula));
  const ahora = new Date().toISOString();
  const cuenta: Cuenta = { uid, cedula: datos.cedula, nombre: datos.nombre, acceso: datos.acceso, activo: true, creadoEn: ahora };
  const batch = writeBatch(db);
  batch.set(doc(db, "cuentas", uid), cuenta);
  batch.set(doc(db, "accesos", datos.cedula), { correo, uid });
  if (!perfil.exists()) {
    batch.set(doc(db, "usuarios", datos.cedula), {
      cedula: datos.cedula,
      nombre: datos.nombre,
      rol: datos.tipologia,
      creadoEn: ahora,
      idPublico: nuevoIdPublico(),
      actualizadoEn: serverTimestamp(),
    });
  }
  if (marcarIniciado) batch.set(doc(db, "config", "iniciado"), { por: datos.cedula, en: ahora });
  await batch.commit();
}

// Primera cuenta: la del desarrollador, con acceso completo. Solo funciona
// mientras no exista config/iniciado; despues, las cuentas las crea RyC.
// Si esa cedula ya tenia perfil (Hernando ya usaba la bitacora), se enlaza
// tal cual, con sus cajas, su firma y su id en el directorio.
export async function configuracionInicial(datos: Omit<DatosCuentaNueva, "acceso">): Promise<Sesion> {
  const correo = correoDe(datos.cedula, 1);
  // Si un intento anterior alcanzo a crear la cuenta de Firebase pero se
  // corto antes de guardar lo demas, la retomo con el mismo PIN.
  const { user } = await createUserWithEmailAndPassword(auth, correo, datos.pin).catch(async (e) => {
    const codigo = (e as { code?: string }).code ?? "";
    if (!codigo.includes("email-already-in-use")) throw new IngresoError("No se pudo crear la cuenta.");
    return signInWithEmailAndPassword(auth, correo, datos.pin).catch(() => {
      throw new IngresoError("Esa cédula ya tiene cuenta con otro PIN.");
    });
  });
  await registrarCuenta(user.uid, correo, { ...datos, acceso: "desarrollador" }, true);
  const sesion = await sesionDe(user);
  if (!sesion) throw new IngresoError("No se pudo iniciar la sesión.");
  return sesion;
}

// RyC crea la cuenta de otra persona con el PIN que eligio.
export async function crearCuenta(datos: DatosCuentaNueva) {
  const previo = await getDoc(doc(db, "accesos", datos.cedula));
  if (previo.exists()) throw new IngresoError("Esa cédula ya tiene cuenta. Si olvidó el PIN, restablécelo.");
  const correo = correoDe(datos.cedula, 1);
  const uid = await crearCuentaFirebase(correo, datos.pin);
  await registrarCuenta(uid, correo, datos, false);
}

// Firebase no deja cambiarle la contraseña a otra persona desde la app,
// asi que "restablecer PIN" crea una cuenta interna nueva (v2, v3...) para
// esa cedula y desactiva la anterior. Para la persona es transparente:
// sigue entrando con su cedula, ahora con el PIN nuevo.
export async function restablecerPin(cuenta: Cuenta, pin: string) {
  const acceso = await getDoc(doc(db, "accesos", cuenta.cedula));
  const actual = acceso.exists() ? Number((acceso.data() as { correo: string }).correo.match(/\.v(\d+)@/)?.[1] ?? 1) : 1;
  const correo = correoDe(cuenta.cedula, actual + 1);
  const uid = await crearCuentaFirebase(correo, pin);
  const batch = writeBatch(db);
  batch.set(doc(db, "cuentas", uid), { ...cuenta, uid, creadoEn: new Date().toISOString() });
  batch.delete(doc(db, "cuentas", cuenta.uid));
  batch.set(doc(db, "accesos", cuenta.cedula), { correo, uid });
  await batch.commit();
}

// Cambia el PIN propio; pide el actual para confirmar.
export async function cambiarMiPin(actual: string, nuevo: string) {
  const user = auth.currentUser;
  if (!user?.email) throw new IngresoError("Vuelve a ingresar e intenta de nuevo.");
  try {
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, actual));
  } catch {
    throw new IngresoError("El PIN actual no es correcto.");
  }
  await updatePassword(user, nuevo);
}

// Cambia el acceso, el estado (activa) o el nombre de una cuenta.
export async function actualizarCuenta(uid: string, cambios: Partial<Pick<Cuenta, "acceso" | "activo" | "nombre">>) {
  await updateDoc(doc(db, "cuentas", uid), cambios);
}

// Escucha todas las cuentas (solo RyC y el director pueden).
export function escucharCuentas(onCambio: (cuentas: Cuenta[]) => void): Unsubscribe {
  return escucharConsulta(collection(db, "cuentas"), (snap) => onCambio(snap.docs.map((d) => d.data() as Cuenta)));
}

// Lee todos los perfiles una vez (solo RyC y el director pueden).
export async function listarUsuarios(): Promise<Usuario[]> {
  return (await getDocs(collection(db, "usuarios"))).docs.map((d) => d.data() as Usuario);
}
