// Base institucional de historias academicas (formato RegistroDoc):
// importar, leer, guardar cambios con su log, confirmar cajas y corregir
// numeros de documento.

import {
  FieldPath,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import type { CambioCampo, ExpedienteBase } from "@bitacora/core";
import { cambiosExpediente, claveExpediente, mezclarImportacion, unirCatalogo } from "@bitacora/core";
import { db, escucharConsulta, escucharDoc } from "../firebase";

// La base institucional va por vigencia y, dentro, en un bloque por caja de
// origen: base/{vigencia}/bloques/{cajaOrigen} con un mapa de expedientes.
// Asi abrir una vigencia son ~50-75 lecturas y no 2.000 (el plan gratuito
// de Firebase da 50.000 lecturas al dia para todo el equipo).

// Resumen de una vigencia importada (cuantos expedientes, cuando, quien).
export interface Vigencia {
  vigencia: number;
  expedientes: number;
  importadoEn: string;
  importadoPor: string;
}

interface Bloque {
  vigencia: number;
  cajaOrigen: string;
  expedientes: Record<string, ExpedienteBase>;
}

// Quien hace un cambio: queda en el log y en "actualizado por".
export interface Autor {
  cedula: string;
  nombre: string;
  // Solo cuando quien guarda es un monitor: lo que marque como revisado
  // queda como organizado por el (y se resalta con su color).
  idPublico?: string;
}

// Una entrada del log de cambios de un expediente.
export interface EntradaLog {
  id?: string;
  vigencia: number;
  documento: string;
  en: string;
  porCedula: string;
  porNombre: string;
  accion: string;
  cambios: CambioCampo[];
}

// Firestore no acepta campos en undefined: los opcionales que no tienen
// valor simplemente no se guardan.
function sinIndefinidos<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

const bloquesCol = (vigencia: number) => collection(db, "base", String(vigencia), "bloques");
const bloqueDoc = (vigencia: number, caja: string) => doc(db, "base", String(vigencia), "bloques", caja);

// Escucha las vigencias importadas, de la mas nueva a la mas vieja.
export function escucharVigencias(onCambio: (v: Vigencia[]) => void): Unsubscribe {
  return escucharConsulta(collection(db, "base"), (snap) =>
    onCambio(snap.docs.map((d) => d.data() as Vigencia).sort((a, b) => b.vigencia - a.vigencia)),
  );
}

// Escucha todos los expedientes de una vigencia (todos sus bloques).
export function escucharBase(vigencia: number, onCambio: (e: ExpedienteBase[]) => void): Unsubscribe {
  return escucharConsulta(bloquesCol(vigencia), (snap) =>
    onCambio(snap.docs.flatMap((d) => Object.values((d.data() as Bloque).expedientes ?? {}))),
  );
}

// Lectura de una sola vez (para exportar), sin quedar escuchando cambios.
export async function leerBase(vigencia: number): Promise<ExpedienteBase[]> {
  const snap = await getDocs(bloquesCol(vigencia));
  return snap.docs.flatMap((d) => Object.values((d.data() as Bloque).expedientes ?? {}));
}

// Escucha la lista de tipos documentales (hoja Listas).
export function escucharCatalogo(onCambio: (tipos: string[]) => void): Unsubscribe {
  return escucharDoc(doc(db, "catalogo", "documentos"), (snap) => onCambio((snap.data()?.tipos as string[]) ?? []));
}

// Suma tipos documentales nuevos a la lista de la base (sin repetir). Lo
// usa el dictado de expedientes cuando aparece un documento que no estaba.
export async function agregarAlCatalogo(tipos: string[]) {
  const ref = doc(db, "catalogo", "documentos");
  await runTransaction(db, async (tx) => {
    const actual = await tx.get(ref);
    tx.set(ref, { tipos: unirCatalogo((actual.data()?.tipos as string[]) ?? [], tipos) });
  });
}

// Lo que paso al importar: cuantos se agregaron, actualizaron o conservaron.
export interface ResultadoImportacion {
  bloques: number;
  agregados: number;
  reemplazados: number;
  conservados: number;
}

// Pobla la base desde el Excel: toda la vigencia o solo algunas cajas de
// origen. Lo que ya se edito en la app se conserva; el resto se toma del
// Excel. Tambien suma al catalogo los tipos documentales de su hoja Listas.
export async function importarBase(
  vigencia: number,
  expedientes: ExpedienteBase[],
  catalogo: string[],
  quien: Autor,
  onProgreso?: (hechos: number, total: number) => void,
): Promise<ResultadoImportacion> {
  // Cada expediente se busca por documento en toda la vigencia: si ya esta
  // en la base, se mezcla en su bloque de siempre (aunque en el Excel
  // figure en otra caja), asi nunca queda dos veces.
  const existentes = await getDocs(bloquesCol(vigencia));
  const bloqueDe = new Map<string, string>();
  for (const d of existentes.docs) {
    for (const e of Object.values((d.data() as Bloque).expedientes ?? {})) bloqueDe.set(e.documento, d.id);
  }
  expedientes = expedientes.map((e) => (bloqueDe.has(e.documento) ? { ...e, cajaOrigen: bloqueDe.get(e.documento)! } : e));

  const porCaja = new Map<string, ExpedienteBase[]>();
  for (const e of expedientes) {
    const grupo = porCaja.get(e.cajaOrigen) ?? [];
    grupo.push(e);
    porCaja.set(e.cajaOrigen, grupo);
  }
  const resultado: ResultadoImportacion = { bloques: porCaja.size, agregados: 0, reemplazados: 0, conservados: 0 };
  const cajas = [...porCaja.keys()];
  let hechos = 0;
  // De a 20 bloques por escritura: cada uno pesa unos 20 KB.
  for (let i = 0; i < cajas.length; i += 20) {
    const tanda = cajas.slice(i, i + 20);
    const batch = writeBatch(db);
    tanda.forEach((caja) => {
      const previo = existentes.docs.find((d) => d.id === caja);
      const actuales = Object.values((previo?.data() as Bloque | undefined)?.expedientes ?? {});
      const m = mezclarImportacion(actuales, porCaja.get(caja)!);
      resultado.agregados += m.agregados;
      resultado.reemplazados += m.reemplazados;
      resultado.conservados += m.conservados;
      const bloque: Bloque = {
        vigencia,
        cajaOrigen: caja,
        expedientes: Object.fromEntries(m.expedientes.map((e) => [claveExpediente(e.documento), e])),
      };
      batch.set(bloqueDoc(vigencia, caja), bloque);
    });
    await batch.commit();
    hechos += tanda.length;
    onProgreso?.(hechos, cajas.length);
  }

  // Resumen de la vigencia, contando todo lo que quedo (tambien los bloques
  // que no se tocaron en esta importacion).
  const todos = await getDocs(bloquesCol(vigencia));
  const total = todos.docs.reduce((s, d) => s + Object.keys((d.data() as Bloque).expedientes ?? {}).length, 0);
  const resumen: Vigencia = { vigencia, expedientes: total, importadoEn: new Date().toISOString(), importadoPor: quien.nombre };
  await setDoc(doc(db, "base", String(vigencia)), resumen);

  if (catalogo.length) {
    const actual = await getDoc(doc(db, "catalogo", "documentos"));
    await setDoc(doc(db, "catalogo", "documentos"), { tipos: unirCatalogo((actual.data()?.tipos as string[]) ?? [], catalogo) });
  }
  return resultado;
}

// Guarda los cambios de un expediente y deja constancia en el log de quien
// cambio que. Va en una transaccion sobre el bloque para no pisar lo que
// otra persona haya guardado en otro expediente de la misma caja.
export async function guardarExpedienteBase(
  vigencia: number,
  antes: ExpedienteBase,
  despues: ExpedienteBase,
  quien: Autor,
  accion = "Edición",
) {
  const cambios = cambiosExpediente(antes, despues);
  if (!cambios.length) return;
  const en = new Date().toISOString();
  const clave = claveExpediente(antes.documento);
  const entrada: EntradaLog = { vigencia, documento: antes.documento, en, porCedula: quien.cedula, porNombre: quien.nombre, accion, cambios };
  // El cambio y su registro en el log van juntos: o quedan los dos o ninguno.
  // "ultimo" le dice a las reglas cual expediente del bloque se toco (un
  // monitor solo puede tocar uno a la vez, y solo si esta asignado).
  await runTransaction(db, async (tx) => {
    const ref = bloqueDoc(vigencia, antes.cajaOrigen);
    const snap = await tx.get(ref);
    const bloque = snap.data() as Bloque | undefined;
    if (!bloque?.expedientes?.[clave]) throw new Error("El expediente ya no está en la base.");
    const organizadoPor = quien.idPublico && despues.revisado ? quien.idPublico : despues.organizadoPor;
    tx.update(ref, new FieldPath("expedientes", clave), sinIndefinidos({ ...despues, organizadoPor, actualizadoEn: en, actualizadoPor: quien.nombre }), "ultimo", clave);
    tx.set(doc(collection(db, "log")), entrada);
  });
}

// El numero de documento es la llave del expediente: corregirlo es moverlo
// de llave dentro de su bloque, dejando el numero anterior y el motivo.
export async function corregirDocumento(
  vigencia: number,
  e: ExpedienteBase,
  nuevo: string,
  motivo: string,
  quien: Autor,
) {
  const en = new Date().toISOString();
  const anterior = claveExpediente(e.documento);
  const clave = claveExpediente(nuevo);
  const corregido: ExpedienteBase = sinIndefinidos({
    ...e,
    documento: nuevo,
    documentoAnterior: e.documento,
    motivoCorreccion: motivo,
    actualizadoEn: en,
    actualizadoPor: quien.nombre,
  });
  const base = { vigencia, en, porCedula: quien.cedula, porNombre: quien.nombre, accion: "Corrección de documento" };
  const cambios = [
    { campo: "Documento", antes: e.documento, despues: nuevo },
    { campo: "Motivo", antes: "—", despues: motivo },
  ];
  await runTransaction(db, async (tx) => {
    const ref = bloqueDoc(vigencia, e.cajaOrigen);
    const bloque = (await tx.get(ref)).data() as Bloque | undefined;
    if (!bloque?.expedientes?.[anterior]) throw new Error("El expediente ya no está en la base.");
    if (bloque.expedientes[clave]) throw new Error(`El documento ${nuevo} ya existe en esta caja de origen.`);
    const expedientes = { ...bloque.expedientes, [clave]: corregido };
    delete expedientes[anterior];
    tx.set(ref, { ...bloque, expedientes, ultimo: clave, eliminado: anterior });
    // El log queda en los dos numeros, para encontrarlo por cualquiera.
    tx.set(doc(collection(db, "log")), { ...base, documento: nuevo, cambios });
    tx.set(doc(collection(db, "log")), { ...base, documento: e.documento, cambios });
  });
}

// RyC confirma de una vez la caja de varios expedientes (por ejemplo, toda
// la caja 12 que organizo un monitor). Un registro de log por expediente.
export async function confirmarCajas(vigencia: number, expedientes: ExpedienteBase[], quien: Autor) {
  const en = new Date().toISOString();
  const porBloque = new Map<string, ExpedienteBase[]>();
  for (const e of expedientes) porBloque.set(e.cajaOrigen, [...(porBloque.get(e.cajaOrigen) ?? []), e]);
  let batch = writeBatch(db);
  let ops = 0;
  for (const [caja, grupo] of porBloque) {
    const pares: unknown[] = [];
    for (const e of grupo) {
      pares.push(new FieldPath("expedientes", claveExpediente(e.documento), "cajaConfirmada"), true);
      pares.push(new FieldPath("expedientes", claveExpediente(e.documento), "actualizadoEn"), en);
      pares.push(new FieldPath("expedientes", claveExpediente(e.documento), "actualizadoPor"), quien.nombre);
      const entrada: EntradaLog = {
        vigencia, documento: e.documento, en, porCedula: quien.cedula, porNombre: quien.nombre,
        accion: "Confirmación de caja", cambios: [{ campo: "Caja confirmada", antes: "No", despues: `Sí (caja ${e.caja})` }],
      };
      batch.set(doc(collection(db, "log")), entrada);
      ops++;
    }
    const [primero, primerValor, ...resto] = pares;
    batch.update(bloqueDoc(vigencia, caja), primero as FieldPath, primerValor, ...resto);
    ops++;
    if (ops > 400) {
      await batch.commit();
      batch = writeBatch(db);
      ops = 0;
    }
  }
  if (ops) await batch.commit();
}

// Escucha el log de cambios de un expediente, del mas nuevo al mas viejo.
export function escucharLog(vigencia: number, documento: string, onCambio: (log: EntradaLog[]) => void): Unsubscribe {
  const q = query(collection(db, "log"), where("vigencia", "==", vigencia), where("documento", "==", documento));
  return escucharConsulta(q, (snap) =>
    onCambio(snap.docs.map((d) => ({ ...(d.data() as EntradaLog), id: d.id })).sort((a, b) => b.en.localeCompare(a.en))),
  );
}
