import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInAnonymously, type Auth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";

// Con VITE_EMULADORES=1 la app usa los emuladores locales de Firebase (una
// base vacia en el computador) en vez de la base real: es para probar
// cambios de reglas o de cuentas sin tocar los datos de nadie.
const emuladores = import.meta.env.VITE_EMULADORES === "1";

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: emuladores ? "demo-bitacora" : import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
if (emuladores) connectFirestoreEmulator(db, "127.0.0.1", 8080);
conectarAuth(auth);

// Toda instancia de Auth (tambien la temporal con la que RyC crea cuentas)
// tiene que ir al mismo lugar: al emulador cuando se esta probando.
export function conectarAuth(instancia: Auth): Auth {
  if (emuladores) connectAuthEmulator(instancia, "http://127.0.0.1:9099", { disableWarnings: true });
  return instancia;
}

// Antes de ingresar abro una sesion anonima: con ella se puede leer si el
// sistema ya fue configurado y el acceso de una cedula, y nada mas (las
// reglas exigen una cuenta con cedula + PIN para todo lo demas).
export async function entrarAnonimo() {
  const credencial = await signInAnonymously(auth);
  return credencial.user;
}
