import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);

// No manejo contraseñas: entro anónimo a Firebase solo para que las reglas
// de Firestore tengan un auth.uid válido, y la identidad real (la cédula)
// la resuelvo yo mismo contra la coleccion "usuarios". Es un candado
// liviano, a proposito -esto lo usamos entre companeros del mismo equipo.
export async function entrarAnonimo() {
  const credencial = await signInAnonymously(auth);
  return credencial.user;
}
