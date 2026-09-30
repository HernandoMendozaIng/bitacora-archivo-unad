// Pruebas de firestore.rules contra el emulador. Se corren con
// `npm run test:reglas` desde la raiz (necesita Java para el emulador).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, getDocs, collection, setDoc, updateDoc, writeBatch } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-bitacora",
    firestore: { rules: readFileSync(resolve(__dirname, "../../../firestore.rules"), "utf8") },
  });
});
afterAll(() => env.cleanup());
beforeEach(() => env.clearFirestore());

const ahora = "2026-09-30T10:00:00.000Z";
const cuenta = (uid: string, cedula: string, acceso: string, activo = true) => ({
  uid, cedula, nombre: `Persona ${cedula}`, acceso, activo, creadoEn: ahora,
});
const perfil = (cedula: string, idPublico = `id${cedula}`) => ({
  cedula, nombre: `Persona ${cedula}`, rol: "Monitor", creadoEn: ahora, idPublico,
});
const caja = (cedula: string) => ({
  numero: "1", carpetas: 20, fechaInicio: "2026-09-01", fechaFin: null, estado: "en_progreso",
  monitorCedula: cedula, anioDocumentos: 2021, clasificacion: "INACTIVA", compartidaCon: null,
});

// Escenario ya configurado: una RyC, dos monitores, un director y un
// monitor desactivado, cada uno con su perfil.
async function sembrar() {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "config/iniciado"), { por: "100", en: ahora });
    const gente: [string, string, string, boolean?][] = [
      ["dev", "400", "desarrollador"], ["ryc", "100", "ryc"], ["m1", "201", "monitor"], ["m2", "202", "monitor"], ["dir", "300", "director"], ["off", "203", "monitor", false],
    ];
    for (const [uid, cedula, acceso, activo] of gente) {
      await setDoc(doc(db, "cuentas", uid), cuenta(uid, cedula, acceso, activo ?? true));
      await setDoc(doc(db, "accesos", cedula), { correo: `${cedula}.v1@x.firebaseapp.com`, uid });
      await setDoc(doc(db, "usuarios", cedula), perfil(cedula));
    }
    await setDoc(doc(db, "usuarios/202/cajas/1_2021_INACTIVA"), caja("202"));
  });
}

const como = (uid: string) => env.authenticatedContext(uid).firestore();
const anonimo = () => env.authenticatedContext("anon", { firebase: { sign_in_provider: "anonymous" } }).firestore();

describe("antes de ingresar (sesion anonima)", () => {
  beforeEach(sembrar);

  it("puede ver si el sistema esta iniciado y el acceso de una cedula", async () => {
    await assertSucceeds(getDoc(doc(anonimo(), "config/iniciado")));
    await assertSucceeds(getDoc(doc(anonimo(), "accesos/201")));
  });

  it("no puede listar accesos ni leer perfiles o cajas", async () => {
    await assertFails(getDocs(collection(anonimo(), "accesos")));
    await assertFails(getDoc(doc(anonimo(), "usuarios/201")));
    await assertFails(getDocs(collection(anonimo(), "usuarios/202/cajas")));
  });

  it("sin sesion no ve ni la configuracion", async () => {
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), "config/iniciado")));
  });
});

describe("configuracion inicial", () => {
  it("la cuenta del desarrollador se crea a si misma junto con config/iniciado", async () => {
    const db = como("nuevo");
    const b = writeBatch(db);
    b.set(doc(db, "cuentas/nuevo"), cuenta("nuevo", "400", "desarrollador"));
    b.set(doc(db, "accesos/400"), { correo: "400.v1@x.firebaseapp.com", uid: "nuevo" });
    b.set(doc(db, "usuarios/400"), perfil("400"));
    b.set(doc(db, "config/iniciado"), { por: "400", en: ahora });
    await assertSucceeds(b.commit());
  });

  it("el arranque no sirve para crear una cuenta de RyC", async () => {
    const db = como("nuevo");
    const b = writeBatch(db);
    b.set(doc(db, "cuentas/nuevo"), cuenta("nuevo", "100", "ryc"));
    b.set(doc(db, "config/iniciado"), { por: "100", en: ahora });
    await assertFails(b.commit());
  });

  it("una cuenta recien creada lee el perfil de su propia cedula, no el de otros", async () => {
    await sembrar();
    const db = env.authenticatedContext("recien", { email: "201.v1@x.firebaseapp.com" }).firestore();
    await assertSucceeds(getDoc(doc(db, "usuarios/201")));
    await assertFails(getDoc(doc(db, "usuarios/202")));
  });

  it("no se puede crear una cuenta de RyC por fuera del arranque", async () => {
    const db = como("colado");
    await assertFails(setDoc(doc(db, "cuentas/colado"), cuenta("colado", "999", "ryc")));
  });

  it("una vez iniciado, nadie mas puede auto-nombrarse RyC", async () => {
    await sembrar();
    const db = como("colado");
    const b = writeBatch(db);
    b.set(doc(db, "cuentas/colado"), cuenta("colado", "999", "ryc"));
    b.set(doc(db, "config/iniciado"), { por: "999", en: ahora });
    await assertFails(b.commit());
  });
});

describe("Registro y Control", () => {
  beforeEach(sembrar);

  it("crea cuentas, accesos y perfiles", async () => {
    const db = como("ryc");
    const b = writeBatch(db);
    b.set(doc(db, "cuentas/m3"), cuenta("m3", "204", "monitor"));
    b.set(doc(db, "accesos/204"), { correo: "204.v1@x.firebaseapp.com", uid: "m3" });
    b.set(doc(db, "usuarios/204"), perfil("204"));
    await assertSucceeds(b.commit());
  });

  it("cambia accesos, desactiva cuentas y lista usuarios", async () => {
    const db = como("ryc");
    await assertSucceeds(updateDoc(doc(db, "cuentas/m1"), { acceso: "ryc" }));
    await assertSucceeds(updateDoc(doc(db, "cuentas/m2"), { activo: false }));
    await assertSucceeds(getDocs(collection(db, "usuarios")));
    await assertSucceeds(getDocs(collection(db, "cuentas")));
  });

  it("puede modificar las cajas de cualquier monitor", async () => {
    await assertSucceeds(updateDoc(doc(como("ryc"), "usuarios/202/cajas/1_2021_INACTIVA"), { carpetas: 25 }));
  });

  it("no puede guardar un acceso inventado", async () => {
    await assertFails(updateDoc(doc(como("ryc"), "cuentas/m1"), { acceso: "superusuario" }));
  });
});

describe("desarrollador", () => {
  beforeEach(sembrar);

  it("puede todo lo de RyC", async () => {
    const db = como("dev");
    await assertSucceeds(setDoc(doc(db, "cuentas/m3"), cuenta("m3", "204", "ryc")));
    await assertSucceeds(updateDoc(doc(db, "usuarios/202/cajas/1_2021_INACTIVA"), { carpetas: 25 }));
    await assertSucceeds(getDocs(collection(db, "usuarios")));
  });

  it("RyC no crea directores ni toca sus cuentas; el desarrollador si", async () => {
    const db = como("ryc");
    await assertFails(setDoc(doc(db, "cuentas/d2"), cuenta("d2", "301", "director")));
    await assertFails(updateDoc(doc(db, "cuentas/m1"), { acceso: "director" }));
    await assertFails(updateDoc(doc(db, "cuentas/dir"), { activo: false }));
    await assertFails(deleteDoc(doc(db, "cuentas/dir")));
    await assertSucceeds(setDoc(doc(como("dev"), "cuentas/d2"), cuenta("d2", "301", "director")));
    await assertSucceeds(updateDoc(doc(como("dev"), "cuentas/dir"), { activo: false }));
  });

  it("RyC no puede quitarle, cambiarle ni copiar el acceso de desarrollador", async () => {
    const db = como("ryc");
    await assertFails(updateDoc(doc(db, "cuentas/dev"), { acceso: "monitor" }));
    await assertFails(updateDoc(doc(db, "cuentas/dev"), { activo: false }));
    await assertFails(deleteDoc(doc(db, "cuentas/dev")));
    await assertFails(setDoc(doc(db, "cuentas/m3"), cuenta("m3", "204", "desarrollador")));
    await assertFails(updateDoc(doc(db, "cuentas/m1"), { acceso: "desarrollador" }));
  });
});

describe("monitor", () => {
  beforeEach(sembrar);

  it("lee y escribe lo suyo", async () => {
    const db = como("m1");
    await assertSucceeds(getDoc(doc(db, "usuarios/201")));
    await assertSucceeds(setDoc(doc(db, "usuarios/201/cajas/1_2021_INACTIVA"), caja("201")));
    await assertSucceeds(updateDoc(doc(db, "usuarios/201"), { nombre: "Nuevo nombre" }));
  });

  it("elige su color, pero solo un color valido", async () => {
    const db = como("m1");
    await assertSucceeds(updateDoc(doc(db, "usuarios/201"), { color: "#1baf7a" }));
    await assertFails(updateDoc(doc(db, "usuarios/201"), { color: "url(javascript:1)" }));
  });

  it("ve lo de los demas pero no puede modificarlo", async () => {
    const db = como("m1");
    await assertSucceeds(getDoc(doc(db, "usuarios/202/cajas/1_2021_INACTIVA")));
    await assertFails(updateDoc(doc(db, "usuarios/202/cajas/1_2021_INACTIVA"), { carpetas: 1 }));
    await assertFails(deleteDoc(doc(db, "usuarios/202/cajas/1_2021_INACTIVA")));
    await assertFails(updateDoc(doc(db, "usuarios/202"), { nombre: "Otro" }));
  });

  it("no puede darse mas permisos ni crear cuentas", async () => {
    const db = como("m1");
    await assertFails(updateDoc(doc(db, "cuentas/m1"), { acceso: "ryc" }));
    await assertFails(setDoc(doc(db, "cuentas/m9"), cuenta("m9", "209", "monitor")));
    await assertFails(setDoc(doc(db, "accesos/209"), { correo: "x@y.com", uid: "m9" }));
  });

  it("no puede listar las cedulas del equipo ni ver otras cuentas", async () => {
    const db = como("m1");
    await assertFails(getDocs(collection(db, "usuarios")));
    await assertFails(getDoc(doc(db, "cuentas/m2")));
    await assertSucceeds(getDoc(doc(db, "cuentas/m1")));
  });

  it("publica en el directorio solo con su propio id publico", async () => {
    const db = como("m1");
    const resumen = (id: string) => ({ id, nombre: "Persona", tipologia: "Monitor", firma: false, metas: [], cajas: [] });
    await assertSucceeds(setDoc(doc(db, "monitores/id201"), resumen("id201")));
    await assertFails(setDoc(doc(db, "monitores/id202"), resumen("id202")));
  });

  it("desactivado, ya no puede leer ni escribir", async () => {
    const db = como("off");
    await assertFails(getDoc(doc(db, "usuarios/203")));
    await assertFails(setDoc(doc(db, "usuarios/203/cajas/1_2021_INACTIVA"), caja("203")));
  });
});

describe("base institucional y log", () => {
  beforeEach(sembrar);
  const bloque = { vigencia: 2021, cajaOrigen: "45", expedientes: { "123": { documento: "123" } } };
  const entrada = (cedula: string) => ({
    vigencia: 2021, documento: "321", en: ahora, porCedula: cedula, porNombre: "X", accion: "Edición", cambios: [],
  });

  it("RyC importa bloques y deja log a su nombre", async () => {
    const db = como("ryc");
    await assertSucceeds(setDoc(doc(db, "base/2021/bloques/45"), bloque));
    await assertSucceeds(setDoc(doc(db, "log/a1"), entrada("100")));
    await assertSucceeds(setDoc(doc(db, "catalogo/documentos"), { tipos: ["Hoja de vida"] }));
  });

  it("nadie firma el log a nombre de otro, ni lo edita o borra", async () => {
    await assertFails(setDoc(doc(como("ryc"), "log/a2"), entrada("201")));
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "log/a3"), entrada("100")));
    await assertFails(updateDoc(doc(como("ryc"), "log/a3"), { accion: "otra" }));
    await assertFails(deleteDoc(doc(como("ryc"), "log/a3")));
  });

  it("el monitor y el director leen la base pero no la escriben", async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "base/2021/bloques/45"), bloque));
    for (const uid of ["m1", "dir"]) {
      const db = como(uid);
      await assertSucceeds(getDocs(collection(db, "base/2021/bloques")));
      await assertFails(setDoc(doc(db, "base/2021/bloques/45"), bloque));
      await assertFails(setDoc(doc(db, "catalogo/documentos"), { tipos: [] }));
    }
  });

  it("un bloque debe guardarse con su propia caja de origen", async () => {
    await assertFails(setDoc(doc(como("ryc"), "base/2021/bloques/46"), bloque));
  });
});

describe("monitor editando la base asignada", () => {
  const exp = (documento: string, estado: string, extra: Record<string, unknown> = {}) => ({
    documento, estado, cajaOrigen: "45", caja: "45", revisado: false, ...extra,
  });
  const bloque = (expedientes: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
    vigencia: 2021, cajaOrigen: "45", expedientes, ...extra,
  });
  beforeEach(async () => {
    await sembrar();
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, "base/2021/bloques/45"), bloque({ a: exp("a", "INACTIVO"), b: exp("b", "ACTIVO") }));
      await setDoc(doc(db, "base/2021/bloques/46"), { vigencia: 2021, cajaOrigen: "46", expedientes: { c: { ...exp("c", "INACTIVO"), cajaOrigen: "46" } } });
      await setDoc(doc(db, "asignaciones/201"), { cedula: "201", nombre: "M1", porCaja: { "2021": ["45"] }, porEstado: [] });
      await setDoc(doc(db, "asignaciones/202"), { cedula: "202", nombre: "M2", porCaja: {}, porEstado: ["2021-INACTIVO"] });
    });
  });

  it("por caja de origen: edita un expediente de su caja", async () => {
    const db = como("m1");
    await assertSucceeds(setDoc(doc(db, "base/2021/bloques/45"), bloque({ a: exp("a", "INACTIVO", { caja: "12", revisado: true }), b: exp("b", "ACTIVO") }, { ultimo: "a" })));
  });

  it("no puede tocar dos expedientes a la vez ni una caja que no es suya", async () => {
    const db = como("m1");
    await assertFails(setDoc(doc(db, "base/2021/bloques/45"), bloque({ a: exp("a", "INACTIVO", { caja: "12" }), b: exp("b", "ACTIVO", { caja: "12" }) }, { ultimo: "a" })));
    await assertFails(setDoc(doc(db, "base/2021/bloques/46"), { vigencia: 2021, cajaOrigen: "46", expedientes: { c: { ...exp("c", "INACTIVO", { caja: "9" }), cajaOrigen: "46" } }, ultimo: "c" }));
  });

  it("por vigencia y Estado: solo los de ese Estado", async () => {
    const db = como("m2");
    await assertSucceeds(setDoc(doc(db, "base/2021/bloques/45"), bloque({ a: exp("a", "INACTIVO", { caja: "12" }), b: exp("b", "ACTIVO") }, { ultimo: "a" })));
    await assertFails(setDoc(doc(db, "base/2021/bloques/45"), bloque({ a: exp("a", "INACTIVO"), b: exp("b", "ACTIVO", { caja: "3" }) }, { ultimo: "b" })));
  });

  it("no puede confirmar cajas ni aceptar clasificaciones; RyC si", async () => {
    await assertFails(setDoc(doc(como("m1"), "base/2021/bloques/45"), bloque({ a: exp("a", "INACTIVO", { caja: "12", cajaConfirmada: true }), b: exp("b", "ACTIVO") }, { ultimo: "a" })));
    await assertFails(setDoc(doc(como("m1"), "base/2021/bloques/45"), bloque({ a: exp("a", "INACTIVO", { clasificacionAceptada: true }), b: exp("b", "ACTIVO") }, { ultimo: "a" })));
    await assertSucceeds(setDoc(doc(como("ryc"), "base/2021/bloques/45"), bloque({ a: exp("a", "INACTIVO", { caja: "12", cajaConfirmada: true }), b: exp("b", "ACTIVO") })));
  });

  it("corrige un numero de documento asignado, moviendo la llave", async () => {
    const db = como("m1");
    await assertSucceeds(setDoc(doc(db, "base/2021/bloques/45"), bloque({ z: exp("z", "INACTIVO"), b: exp("b", "ACTIVO") }, { ultimo: "z", eliminado: "a" })));
  });

  it("sin asignacion no edita nada", async () => {
    await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), "asignaciones/201")));
    await assertFails(setDoc(doc(como("m1"), "base/2021/bloques/45"), bloque({ a: exp("a", "INACTIVO", { caja: "12" }), b: exp("b", "ACTIVO") }, { ultimo: "a" })));
  });

  it("deja log a su nombre", async () => {
    await assertSucceeds(setDoc(doc(como("m1"), "log/x"), { vigencia: 2021, documento: "a", en: ahora, porCedula: "201", porNombre: "M1", accion: "Edición", cambios: [] }));
  });

  it("solo RyC escribe asignaciones y planeacion", async () => {
    await assertFails(setDoc(doc(como("m1"), "asignaciones/201"), { cedula: "201", nombre: "M1", porCaja: { "2021": ["45", "46"] }, porEstado: [] }));
    await assertFails(setDoc(doc(como("m1"), "planeacion/2021-INACTIVA"), { vigencia: 2021, clasificacion: "INACTIVA", cajas: 14 }));
    await assertSucceeds(setDoc(doc(como("ryc"), "planeacion/2021-INACTIVA"), { vigencia: 2021, clasificacion: "INACTIVA", cajas: 14 }));
  });
});

describe("metas asignadas por RyC", () => {
  beforeEach(sembrar);
  const meta = (extra: Record<string, unknown> = {}) => ({ anio: 2021, clasificacion: "INACTIVA", cajas: 13, ...extra });

  it("el monitor pone su meta mientras RyC no la asigne", async () => {
    await assertSucceeds(setDoc(doc(como("m1"), "usuarios/201/metas/2021-INACTIVA"), meta()));
    await assertFails(setDoc(doc(como("m1"), "usuarios/201/metas/2021-INACTIVA"), meta({ asignadaPor: "Yo mismo" })));
  });

  it("una meta asignada por RyC el monitor no la cambia ni la borra", async () => {
    await assertSucceeds(setDoc(doc(como("ryc"), "usuarios/201/metas/2021-INACTIVA"), meta({ asignadaPor: "Ana" })));
    await assertFails(setDoc(doc(como("m1"), "usuarios/201/metas/2021-INACTIVA"), meta({ cajas: 5 })));
    await assertFails(deleteDoc(doc(como("m1"), "usuarios/201/metas/2021-INACTIVA")));
  });
});

describe("director", () => {
  beforeEach(sembrar);

  it("ve todo", async () => {
    const db = como("dir");
    await assertSucceeds(getDocs(collection(db, "usuarios")));
    await assertSucceeds(getDocs(collection(db, "usuarios/202/cajas")));
    await assertSucceeds(getDocs(collection(db, "monitores")));
  });

  it("no puede modificar nada de los monitores ni de las cuentas", async () => {
    const db = como("dir");
    await assertFails(updateDoc(doc(db, "usuarios/202/cajas/1_2021_INACTIVA"), { carpetas: 1 }));
    await assertFails(updateDoc(doc(db, "cuentas/m1"), { activo: false }));
    await assertFails(setDoc(doc(db, "usuarios/202/metas/2021-INACTIVA"), { anio: 2021, clasificacion: "INACTIVA", cajas: 5 }));
  });
});
