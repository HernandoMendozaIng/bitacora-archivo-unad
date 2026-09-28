import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import type { Usuario } from "@bitacora/core";
import { db, entrarAnonimo } from "../firebase";
import { nuevoIdPublico } from "./firma";

const LLAVE_LOCAL = "bitacora.cedula";

export function cedulaGuardada(): string | null {
  return localStorage.getItem(LLAVE_LOCAL);
}

export function guardarSesion(cedula: string) {
  localStorage.setItem(LLAVE_LOCAL, cedula);
}

export function cerrarSesion() {
  localStorage.removeItem(LLAVE_LOCAL);
}

export async function buscarUsuario(cedula: string): Promise<Usuario | null> {
  const ref = doc(db, "usuarios", cedula);
  const snap = await getDoc(ref);
  return snap.exists() ? (snap.data() as Usuario) : null;
}

// La primera vez que alguien entra con una cedula que no existe, le creamos
// el perfil ahi mismo -sin formularios aparte ni que alguien mas lo de
// de alta. Asi cualquier compañero se suma a su propio ritmo.
export const TIPOLOGIA_POR_DEFECTO = "Monitor de acompañamiento estudiantil";

export async function crearPerfil(cedula: string, nombre: string, tipologia: string): Promise<Usuario> {
  await entrarAnonimo();
  const usuario: Usuario = {
    cedula,
    nombre,
    rol: tipologia || TIPOLOGIA_POR_DEFECTO,
    creadoEn: new Date().toISOString(),
    idPublico: nuevoIdPublico(),
  };
  await setDoc(doc(db, "usuarios", cedula), { ...usuario, actualizadoEn: serverTimestamp() });
  guardarSesion(cedula);
  return usuario;
}

export async function iniciarSesion(cedula: string): Promise<Usuario | null> {
  await entrarAnonimo();
  const usuario = await buscarUsuario(cedula);
  if (usuario) guardarSesion(cedula);
  return usuario;
}
