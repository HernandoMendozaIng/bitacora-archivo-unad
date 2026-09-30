// Lectura y escritura de los datos de cada monitor en Firestore: cajas,
// jornadas, metas, directorio del equipo, firmas y expedientes dictados.
// Las funciones "escuchar..." avisan cada vez que algo cambia en la base
// y devuelven una funcion para dejar de escuchar.

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  runTransaction,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import type { Caja, Clasificacion, Expediente, Meta, MonitorPublico, RegistroDiario } from "@bitacora/core";
import { hoyStr, idCaja, mismaCaja, nombreGrupo, esClasificacion } from "@bitacora/core";
import { db, escucharConsulta, escucharDoc } from "../firebase";

// Todo queda debajo de "usuarios/{cedula}" -cada monitor ve solo sus
// propias cajas. Si algun dia el director quiere ver el archivo de todos
// juntos, esa es la coleccion por la que habria que empezar a consultar.
function cajasCol(cedula: string) {
  return collection(db, "usuarios", cedula, "cajas");
}
function cajaDoc(cedula: string, id: string) {
  return doc(db, "usuarios", cedula, "cajas", id);
}
function registroDoc(cedula: string, fecha: string) {
  return doc(db, "usuarios", cedula, "registros", fecha);
}
function metasCol(cedula: string) {
  return collection(db, "usuarios", cedula, "metas");
}
// Id "2021-INACTIVA". Las metas que guarde antes de separar por
// clasificacion tienen id "2021" y no traen el campo.
function idMeta(meta: Pick<Meta, "anio" | "clasificacion">) {
  return meta.clasificacion ? `${meta.anio}-${meta.clasificacion}` : String(meta.anio);
}
function metaDoc(cedula: string, meta: Pick<Meta, "anio" | "clasificacion">) {
  return doc(db, "usuarios", cedula, "metas", idMeta(meta));
}
function monitorDoc(id: string) {
  return doc(db, "monitores", id);
}

// Una caja es la misma solo si coinciden numero, año y clasificacion: la
// caja 3 de 2021 y la caja 3 de 2022 son distintas. Registrar dos veces la
// misma pisaria la vieja sin avisar, asi que freno y aviso.
export class CajaDuplicadaError extends Error {
  constructor(caja: Pick<Caja, "numero" | "anioDocumentos" | "clasificacion">) {
    const grupo =
      caja.anioDocumentos !== null && esClasificacion(caja.clasificacion)
        ? ` de ${nombreGrupo({ anio: caja.anioDocumentos, clasificacion: caja.clasificacion })}`
        : "";
    super(`La caja ${caja.numero}${grupo} ya está registrada. Revisa el número o edítala en el historial.`);
    this.name = "CajaDuplicadaError";
  }
}

type Tx = Parameters<Parameters<typeof runTransaction>[1]>[0];

// Antes de crear una caja miro su id nuevo y, por si es de las viejas, el
// documento que tiene solo el numero como id.
async function verificarNoExiste(tx: Tx, cedula: string, caja: Pick<Caja, "numero" | "anioDocumentos" | "clasificacion">) {
  const nueva = await tx.get(cajaDoc(cedula, idCaja(caja.numero, caja.anioDocumentos, caja.clasificacion)));
  const vieja = await tx.get(cajaDoc(cedula, caja.numero));
  if (nueva.exists() || (vieja.exists() && mismaCaja(vieja.data() as Caja, caja as Caja))) {
    throw new CajaDuplicadaError(caja);
  }
}

// El id viaja con la caja en la app pero no se guarda como campo.
function sinId({ id: _id, ...caja }: Caja): Caja {
  return caja;
}

// Escucha las cajas de un monitor: avisa cada vez que cambian.
export function escucharCajas(
  cedula: string,
  onCambio: (cajas: Caja[]) => void,
): Unsubscribe {
  return escucharConsulta(cajasCol(cedula), (snap) => {
    onCambio(snap.docs.map((d) => ({ ...(d.data() as Caja), id: d.id })));
  });
}

// Escucha lo que el monitor marco hoy al cerrar la jornada (o null).
export function escucharRegistroHoy(
  cedula: string,
  onCambio: (registro: RegistroDiario | null) => void,
): Unsubscribe {
  return escucharDoc(registroDoc(cedula, hoyStr()), (snap) => {
    onCambio(snap.exists() ? (snap.data() as RegistroDiario) : null);
  });
}

// Escucha las metas del monitor (cuantas cajas tiene asignadas por grupo).
export function escucharMetas(
  cedula: string,
  onCambio: (metas: Meta[]) => void,
): Unsubscribe {
  return escucharConsulta(metasCol(cedula), (snap) => {
    onCambio(
      snap.docs.map((d) => {
        const m = d.data() as Partial<Meta> & { anio: number; cajas: number };
        return { anio: m.anio, cajas: m.cajas, clasificacion: m.clasificacion ?? null, asignadaPor: m.asignadaPor ?? null };
      }),
    );
  });
}

// Una meta por vigencia y clasificacion: volver a guardarla la corrige, y
// borrarla deja ese grupo otra vez "sin definir". Si venia de una meta
// vieja sin clasificacion, la vieja se borra en el mismo paso.
export async function guardarMeta(cedula: string, meta: Meta & { clasificacion: Clasificacion }, reemplaza?: Meta) {
  const batch = writeBatch(db);
  batch.set(metaDoc(cedula, meta), meta);
  if (reemplaza && idMeta(reemplaza) !== idMeta(meta)) batch.delete(metaDoc(cedula, reemplaza));
  await batch.commit();
}

// Quita una meta: ese grupo vuelve a quedar "sin definir".
export async function borrarMeta(cedula: string, meta: Meta) {
  await deleteDoc(metaDoc(cedula, meta));
}

// Directorio del equipo: cada monitor publica aqui su resumen (sin cedula)
// y todos lo leen para vincularse. Es poca gente, asi que escucho la
// coleccion entera.
export function escucharEquipo(onCambio: (monitores: MonitorPublico[]) => void): Unsubscribe {
  return escucharConsulta(collection(db, "monitores"), (snap) => {
    onCambio(snap.docs.map((d) => d.data() as MonitorPublico));
  });
}

// Guarda mi resumen en el directorio del equipo.
export async function publicarMonitor(monitor: MonitorPublico) {
  await setDoc(monitorDoc(monitor.id), monitor);
}

// Le da a un perfil viejo su id para el directorio del equipo.
export async function asignarIdPublico(cedula: string, idPublico: string) {
  await updateDoc(doc(db, "usuarios", cedula), { idPublico });
}

// Cambia nombre, tipologia y color del perfil.
export async function actualizarPerfil(cedula: string, cambios: { nombre: string; rol: string; color?: string | null }) {
  await updateDoc(doc(db, "usuarios", cedula), cambios);
}

// Firma de cada monitor como PNG en data URL, con el id publico como id:
// la leen todos porque el informe conjunto lleva la de cada integrante.
// Va en Firestore y no en Storage porque es una imagen chica (la achico
// al cargarla) y asi no hace falta activar otro servicio.
// Escucha UNA firma (no toda la coleccion): cada firma pesa hasta 250 KB,
// asi que solo se descargan las que la pantalla de verdad muestra.
export function escucharFirma(idPublico: string, onCambio: (png: string | null) => void): Unsubscribe {
  return escucharDoc(doc(db, "firmas", idPublico), (snap) => onCambio(snap.exists() ? (snap.data() as { png: string }).png : null));
}

// Guarda (o reemplaza) la firma del monitor.
export async function guardarFirma(idPublico: string, png: string) {
  await setDoc(doc(db, "firmas", idPublico), { id: idPublico, png });
}

// Quita la firma: los informes salen solo con el nombre.
export async function borrarFirma(idPublico: string) {
  await deleteDoc(doc(db, "firmas", idPublico));
}

// Lo que se necesita para abrir una caja nueva.
export interface DatosNuevaCaja {
  numero: string;
  carpetas: number;
  monitorCedula: string;
  anioDocumentos: number | null;
  clasificacion: string | null;
  compartidaCon?: string | null;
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
    compartidaCon: datos.compartidaCon ?? null,
  };
}

// Caja y registro del dia van en la misma transaccion: o quedan los dos o
// ninguno, para que un corte de internet no deje la caja sin su registro.
export async function iniciarCaja(datos: DatosNuevaCaja, fecha: string) {
  const id = idCaja(datos.numero, datos.anioDocumentos, datos.clasificacion);
  await runTransaction(db, async (tx) => {
    await verificarNoExiste(tx, datos.monitorCedula, datos);
    tx.set(cajaDoc(datos.monitorCedula, id), nuevaCaja(datos, fecha));
    const registro: RegistroDiario = {
      fecha,
      cajaNumero: datos.numero,
      cajaId: id,
      carpetas: datos.carpetas,
      estadoDia: "inicio",
    };
    tx.set(registroDoc(datos.monitorCedula, fecha), registro);
  });
}

// Registra que hoy el monitor siguio en la misma caja.
export async function registrarMisma(cedula: string, caja: Caja) {
  const fecha = hoyStr();
  const registro: RegistroDiario = {
    fecha,
    cajaNumero: caja.numero,
    carpetas: caja.carpetas,
    estadoDia: "misma",
  };
  if (caja.id) registro.cajaId = caja.id;
  await setDoc(registroDoc(cedula, fecha), registro);
}

// Cierra la caja de hoy y, si se indica, abre la siguiente, todo junto.
export async function terminarCaja(
  cedula: string,
  caja: Caja,
  siguiente: DatosNuevaCaja | null,
) {
  const fecha = hoyStr();
  await runTransaction(db, async (tx) => {
    const idSiguiente = siguiente ? idCaja(siguiente.numero, siguiente.anioDocumentos, siguiente.clasificacion) : null;
    if (siguiente) await verificarNoExiste(tx, cedula, siguiente);

    const idActual = caja.id ?? caja.numero;
    tx.update(cajaDoc(cedula, idActual), { estado: "terminada", fechaFin: fecha });

    const registro: RegistroDiario = {
      fecha,
      cajaNumero: caja.numero,
      cajaId: idActual,
      carpetas: caja.carpetas,
      estadoDia: "terminada",
    };
    if (siguiente && idSiguiente) {
      tx.set(cajaDoc(cedula, idSiguiente), nuevaCaja({ ...siguiente, monitorCedula: cedula }, fecha));
      registro.siguienteNumero = siguiente.numero;
      registro.siguienteCarpetas = siguiente.carpetas;
      registro.siguienteId = idSiguiente;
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
    // Los registros de antes de los ids nuevos solo traen el numero, que
    // en esas cajas viejas era tambien el id.
    batch.update(cajaDoc(cedula, registro.cajaId ?? registro.cajaNumero), {
      estado: "en_progreso",
      fechaFin: null,
    });
    const siguiente = registro.siguienteId ?? registro.siguienteNumero;
    if (siguiente) batch.delete(cajaDoc(cedula, siguiente));
  }
  batch.delete(registroDoc(cedula, registro.fecha));
  await batch.commit();
}

// Para quien empieza a usar la bitacora con cajas ya hechas: la caja entra
// con sus fechas reales y sin registro diario (esos dias ya pasaron).
export async function registrarCajaAnterior(cedula: string, caja: Caja) {
  await runTransaction(db, async (tx) => {
    await verificarNoExiste(tx, cedula, caja);
    tx.set(cajaDoc(cedula, idCaja(caja.numero, caja.anioDocumentos, caja.clasificacion)), sinId(caja));
  });
}

// Cambia datos de una caja desde el historial.
export async function actualizarCaja(cedula: string, caja: Caja, cambios: Partial<Caja>) {
  await updateDoc(cajaDoc(cedula, caja.id ?? caja.numero), cambios);
}

// Borra una caja del historial.
export async function eliminarCaja(cedula: string, caja: Caja) {
  await deleteDoc(cajaDoc(cedula, caja.id ?? caja.numero));
}

// Convierte un error en un mensaje para mostrar en pantalla.
export function mensajeError(e: unknown): string {
  if (e instanceof CajaDuplicadaError) return e.message;
  return "No se pudo guardar. Revisa tu conexión e intenta de nuevo.";
}

// Expedientes que Hernando dicta por caja. Van bajo su perfil y nunca en
// el directorio del equipo: son datos de estudiantes.
function expedientesCol(cedula: string) {
  return collection(db, "usuarios", cedula, "expedientes");
}

// Escucha los expedientes dictados por Hernando.
export function escucharExpedientes(cedula: string, onCambio: (expedientes: Expediente[]) => void): Unsubscribe {
  return escucharConsulta(expedientesCol(cedula), (snap) => {
    onCambio(snap.docs.map((d) => ({ ...(d.data() as Expediente), id: d.id })));
  });
}

// Guarda un expediente dictado: si trae id lo actualiza, si no lo crea.
export async function guardarExpediente(cedula: string, { id, ...expediente }: Expediente) {
  if (id) await setDoc(doc(expedientesCol(cedula), id), expediente);
  else await addDoc(expedientesCol(cedula), expediente);
}

// Borra un expediente dictado.
export async function borrarExpediente(cedula: string, id: string) {
  await deleteDoc(doc(expedientesCol(cedula), id));
}
