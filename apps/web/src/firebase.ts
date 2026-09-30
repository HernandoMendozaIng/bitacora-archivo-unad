// Conexion con Firebase: la base de datos (Firestore) y las cuentas (Auth).

import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInAnonymously, type Auth } from "firebase/auth";
import {
  clearIndexedDbPersistence,
  connectFirestoreEmulator,
  onSnapshot,
  type DocumentReference,
  type DocumentSnapshot,
  type FirestoreError,
  type Query,
  type QuerySnapshot,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  terminate,
} from "firebase/firestore";

// Con VITE_EMULADORES=1 la app usa los emuladores locales de Firebase (una
// base vacia en el computador) en vez de la base real: es para probar
// cambios de reglas o de cuentas sin tocar los datos de nadie.
const emuladores = import.meta.env.VITE_EMULADORES === "1";

// Datos de conexion del proyecto de Firebase. Vienen del archivo .env
// (no son secretos: cualquier app web de Firebase los publica).
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: emuladores ? "demo-bitacora" : import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

// La app de Firebase: todo lo demas (base, cuentas) sale de aqui.
export const app = initializeApp(firebaseConfig);
// Cache local: lo que ya se descargo queda guardado en el navegador y, al
// volver a abrir la app, Firestore solo pide lo que cambio. Asi la app abre
// mas rapido y gasta menos lecturas del plan gratuito. Funciona aunque haya
// varias pestañas abiertas a la vez.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});
// El servicio de cuentas (ingreso con cedula + PIN).
export const auth = getAuth(app);
if (emuladores) connectFirestoreEmulator(db, "127.0.0.1", 8080);
conectarAuth(auth);

// Toda instancia de Auth (tambien la temporal con la que RyC crea cuentas)
// tiene que ir al mismo lugar: al emulador cuando se esta probando.
export function conectarAuth(instancia: Auth): Auth {
  if (emuladores) connectAuthEmulator(instancia, "http://127.0.0.1:9099", { disableWarnings: true });
  return instancia;
}

// Borra la cache local (se usa al salir): los computadores del archivo
// pueden ser compartidos, y la siguiente persona no debe encontrar datos de
// la anterior guardados en el navegador. Despues hay que recargar la pagina.
export async function borrarCacheLocal() {
  await terminate(db);
  await clearIndexedDbPersistence(db);
}

// Antes de ingresar abro una sesion anonima: con ella se puede leer si el
// sistema ya fue configurado y el acceso de una cedula, y nada mas (las
// reglas exigen una cuenta con cedula + PIN para todo lo demas).
export async function entrarAnonimo() {
  const credencial = await signInAnonymously(auth);
  return credencial.user;
}

// Si una escucha de la base falla (sin permiso, sin conexion...), se deja
// un aviso en la consola en vez de un error suelto. Al salir, la app cierra
// Firestore a proposito: ese "aborted" no es un problema y se ignora.
function alFallar(error: FirestoreError) {
  if (error.code === "aborted" || error.code === "cancelled") return;
  console.warn(`No se pudo leer de la base: ${error.message}`);
}

// Escucha un documento: llama a alCambiar ahora y cada vez que cambie.
// Devuelve una funcion para dejar de escuchar.
export function escucharDoc(ref: DocumentReference, alCambiar: (snap: DocumentSnapshot) => void) {
  return onSnapshot(ref, alCambiar, alFallar);
}

// Igual que escucharDoc, pero para una coleccion o una consulta.
export function escucharConsulta(consulta: Query, alCambiar: (snap: QuerySnapshot) => void) {
  return onSnapshot(consulta, alCambiar, alFallar);
}
