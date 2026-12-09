// Llena el proyecto de DEMOSTRACION con datos inventados.
//
// Nada de lo que crea este script es real: los nombres, las cédulas, los
// expedientes y los monitores salen de listas fijas y de un generador con
// semilla, asi que cada vez que se corre queda la misma demo. Solo funciona
// contra un proyecto cuyo id termine en "-demo": nunca contra la base real.
//
// Uso (desde la raiz del repo):
//   DEMO_API_KEY=... DEMO_APP_ID=... node scripts/sembrar-demo.mjs
//
// Crea (o reutiliza) la cuenta demo y vuelve a escribir todos los datos, asi
// que tambien sirve para dejar la demo como nueva si alguien la desordena.

import { initializeApp } from "firebase/app";
import { createUserWithEmailAndPassword, getAuth, signInWithEmailAndPassword } from "firebase/auth";
import { collection, doc, getDoc, getDocs, getFirestore, writeBatch } from "firebase/firestore";

const PROYECTO = process.env.DEMO_PROJECT_ID ?? "bitacora-archivo-demo";
if (!PROYECTO.endsWith("-demo")) throw new Error(`"${PROYECTO}" no parece un proyecto de demostración.`);
if (!process.env.DEMO_API_KEY || !process.env.DEMO_APP_ID) throw new Error("Faltan DEMO_API_KEY y DEMO_APP_ID.");

const app = initializeApp({
  apiKey: process.env.DEMO_API_KEY,
  authDomain: `${PROYECTO}.firebaseapp.com`,
  projectId: PROYECTO,
  appId: process.env.DEMO_APP_ID,
});
const auth = getAuth(app);
const db = getFirestore(app);

// ---------- La cuenta demo ----------

export const DEMO = { cedula: "1000000001", pin: "202612", nombre: "Cuenta Demo" };
const correo = `${DEMO.cedula}.v1@${PROYECTO}.firebaseapp.com`;

// ---------- Generador con semilla (la demo sale igual cada vez) ----------

let semilla = 20261209;
const azar = () => ((semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648);
const entre = (a, b) => a + Math.floor(azar() * (b - a + 1));
const uno = (lista) => lista[Math.floor(azar() * lista.length)];

const NOMBRES = ["Andrea", "Camilo", "Daniela", "Esteban", "Fernanda", "Gabriel", "Isabel", "Julián", "Karen", "Luis",
  "Mariana", "Nicolás", "Paola", "Ricardo", "Sara", "Tomás", "Valeria", "Wilmer", "Ximena", "Yesid"];
const APELLIDOS = ["Acosta", "Barrios", "Cárdenas", "Durán", "Escobar", "Fuentes", "Guerrero", "Herrera", "Ibarra",
  "Jiménez", "Londoño", "Mejía", "Navarro", "Orozco", "Pineda", "Quintero", "Rojas", "Suárez", "Torres", "Vargas"];
const PROGRAMAS = ["Ingeniería de Sistemas", "Psicología", "Administración de Empresas", "Zootecnia",
  "Licenciatura en Pedagogía Infantil", "Ingeniería Industrial", "Comunicación Social", "Agronomía"];
const TIPOS = ["Formulario de inscripción", "Documento de identidad", "Diploma de bachiller", "Acta de grado de bachiller",
  "Resultado Saber 11", "Fotografía", "Recibo de pago de matrícula", "Certificado de notas"];

// Monitores inventados (sin cuenta: solo aparecen en el equipo).
const MONITORES = [
  { cedula: "9000000001", nombre: "Laura Mejía Durán", color: "#2563eb" },
  { cedula: "9000000002", nombre: "Andrés Pineda Rojas", color: "#16a34a" },
  { cedula: "9000000003", nombre: "Sofía Herrera Vargas", color: "#d97706" },
  { cedula: DEMO.cedula, nombre: DEMO.nombre, color: "#9333ea" },
];

const iso = (d) => d.toISOString().slice(0, 10);
const ddmmaaaa = (d) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
function diaHabil(desde, hasta) {
  for (;;) {
    const d = new Date(desde.getTime() + azar() * (hasta.getTime() - desde.getTime()));
    if (d.getDay() !== 0 && d.getDay() !== 6) return d;
  }
}

// ---------- Escritura por tandas ----------

const pendientes = [];
const poner = (ruta, datos) => pendientes.push([ruta, datos]);
async function escribir() {
  for (let i = 0; i < pendientes.length; i += 400) {
    const batch = writeBatch(db);
    for (const [ruta, datos] of pendientes.slice(i, i + 400)) batch.set(doc(db, ...ruta), datos);
    await batch.commit();
  }
}

// ---------- 1. Cuenta demo (arranque del sistema) ----------

async function cuentaDemo() {
  let user;
  try {
    ({ user } = await createUserWithEmailAndPassword(auth, correo, DEMO.pin));
  } catch (e) {
    if (!String(e.code).includes("email-already-in-use")) throw e;
    ({ user } = await signInWithEmailAndPassword(auth, correo, DEMO.pin));
  }
  const ahora = new Date().toISOString();
  const iniciado = (await getDoc(doc(db, "config", "iniciado")).catch(() => null))?.exists();
  if (!iniciado) {
    const batch = writeBatch(db);
    batch.set(doc(db, "cuentas", user.uid), { uid: user.uid, cedula: DEMO.cedula, nombre: DEMO.nombre, acceso: "desarrollador", activo: true, creadoEn: ahora });
    batch.set(doc(db, "accesos", DEMO.cedula), { correo, uid: user.uid });
    batch.set(doc(db, "config", "iniciado"), { por: DEMO.cedula, en: ahora });
    await batch.commit();
  } else {
    // Si alguien desactivo o cambio la cuenta demo, queda como al principio.
    poner(["cuentas", user.uid], { uid: user.uid, cedula: DEMO.cedula, nombre: DEMO.nombre, acceso: "desarrollador", activo: true, creadoEn: ahora });
    poner(["accesos", DEMO.cedula], { correo, uid: user.uid });
  }
}

// ---------- 2. Monitores, cajas, metas y registros ----------

function equipo() {
  const ahora = new Date().toISOString();
  const cajaNumero = { n: 100 };
  const resumen = [];
  for (const m of MONITORES) {
    const id = `demo${m.cedula.slice(-4)}${"x".repeat(8)}`;
    m.id = id;
    poner(["usuarios", m.cedula], { cedula: m.cedula, nombre: m.nombre, rol: "Monitor de gestión de archivo", creadoEn: ahora, idPublico: id, color: m.color });
    const metas = [
      { anio: 2021, clasificacion: "INACTIVA", cajas: 12, asignadaPor: DEMO.nombre },
      { anio: 2022, clasificacion: "ACTIVA", cajas: 10, asignadaPor: DEMO.nombre },
    ];
    for (const meta of metas) poner(["usuarios", m.cedula, "metas", `${meta.anio}-${meta.clasificacion}`], meta);

    const cajas = [];
    const terminadas = entre(9, 15);
    for (let i = 0; i < terminadas + 1; i++) {
      const numero = String(++cajaNumero.n);
      // La caja en curso empezo esta semana; las cerradas, entre julio y noviembre.
      const inicio = i < terminadas ? diaHabil(new Date("2026-07-06"), new Date("2026-11-27")) : diaHabil(new Date("2026-12-07"), new Date("2026-12-09"));
      const fin = i < terminadas ? new Date(inicio.getTime() + entre(0, 2) * 86400000) : null;
      const anio = azar() < 0.6 ? 2021 : 2022;
      const caja = {
        numero, carpetas: entre(18, 32), fechaInicio: iso(inicio), fechaFin: fin ? iso(fin) : null,
        estado: fin ? "terminada" : "en_progreso", monitorCedula: m.cedula,
        anioDocumentos: anio, clasificacion: anio === 2021 ? "INACTIVA" : "ACTIVA", compartidaCon: null,
      };
      poner(["usuarios", m.cedula, "cajas", `${numero}_${anio}`], caja);
      poner(["usuarios", m.cedula, "registros", caja.fechaInicio], {
        fecha: caja.fechaInicio, cajaNumero: numero, carpetas: caja.carpetas,
        estadoDia: fin ? "terminada" : "inicio", cajaId: `${numero}_${anio}`,
      });
      const { monitorCedula, estado, ...publica } = caja;
      cajas.push(publica);
    }
    poner(["monitores", id], { id, nombre: m.nombre, tipologia: "Monitor de gestión de archivo", firma: false, color: m.color, metas, cajas });
    resumen.push(cajas.length);
  }
  return resumen;
}

// ---------- 3. Base de expedientes (inventada) por vigencia ----------

function base() {
  let documento = 99_000_000;
  for (const vigencia of [2021, 2022]) {
    let total = 0;
    for (let caja = 1; caja <= 14; caja++) {
      const expedientes = {};
      for (let k = 0; k < entre(14, 22); k++) {
        const num = String(++documento * 10 + entre(0, 9));
        const ingreso = new Date(`${vigencia}-0${entre(1, 8)}-1${entre(0, 9)}`);
        const tipos = TIPOS.filter(() => azar() < 0.7);
        const revisado = azar() < 0.62;
        const m = uno(MONITORES);
        expedientes[num] = {
          documento: num, nombre: uno(NOMBRES), apellido1: uno(APELLIDOS), apellido2: uno(APELLIDOS),
          programa: uno(PROGRAMAS), periodoIngreso: `${vigencia}-${azar() < 0.5 ? 1 : 2}`,
          estado: vigencia === 2021 ? "INACTIVO" : "ACTIVO", observaciones: azar() < 0.1 ? "Falta el diploma de bachiller" : null,
          tipoSoporte: "Físico", deposito: "Archivo de gestión", estante: String(entre(1, 6)), cara: uno(["A", "B"]),
          bandeja: String(entre(1, 5)), caja: revisado ? String(100 + entre(1, 40)) : String(caja), carpeta: String(k + 1),
          documentos: tipos.map((tipo, j) => ({ tipo, folio: String(j + 1), fecha: ddmmaaaa(ingreso) })),
          revisado, cajaOrigen: String(caja), unido: false,
          actualizadoEn: revisado ? new Date("2026-10-15").toISOString() : null,
          actualizadoPor: revisado ? m.nombre : null,
          clasificacionCaja: revisado ? (vigencia === 2021 ? "INACTIVA" : "ACTIVA") : null,
          cajaConfirmada: revisado && azar() < 0.8, organizadoPor: revisado ? m.id : null,
        };
        total++;
      }
      poner(["base", String(vigencia), "bloques", String(caja)], { vigencia, cajaOrigen: String(caja), expedientes });
    }
    poner(["base", String(vigencia)], { vigencia, expedientes: total, importadoEn: new Date().toISOString(), importadoPor: DEMO.nombre });
    poner(["planeacion", `${vigencia}-${vigencia === 2021 ? "INACTIVA" : "ACTIVA"}`], { vigencia, clasificacion: vigencia === 2021 ? "INACTIVA" : "ACTIVA", cajas: 60 });
  }
  poner(["catalogo", "documentos"], { tipos: TIPOS });
  for (const m of MONITORES) {
    poner(["asignaciones", m.cedula], {
      cedula: m.cedula, nombre: m.nombre,
      porCaja: { 2021: [String(entre(1, 7)), String(entre(8, 14))] }, porEstado: ["2022-ACTIVO"],
    });
  }
}

// Borra lo que haya dejado una siembra anterior (o un visitante), para que
// la demo no acumule duplicados. "monitores" y "log" no se pueden borrar
// desde la app (las reglas lo impiden): los monitores tienen id fijo y se
// sobrescriben, y el log se limpia con
// firebase firestore:delete log --recursive --project bitacora-archivo-demo
async function limpiar() {
  const rutas = [["asignaciones"], ["planeacion"], ["firmas"]];
  for (const m of MONITORES) for (const sub of ["cajas", "registros", "metas", "expedientes"]) rutas.push(["usuarios", m.cedula, sub]);
  for (const v of ["2021", "2022"]) rutas.push(["base", v, "bloques"]);
  for (const ruta of rutas) {
    const snap = await getDocs(collection(db, ...ruta));
    for (let i = 0; i < snap.docs.length; i += 400) {
      const batch = writeBatch(db);
      snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  }
}

await cuentaDemo();
await limpiar();
const cajas = equipo();
base();
await escribir();
console.log(`Demo lista en ${PROYECTO}: ${pendientes.length} documentos, cajas por monitor ${cajas.join(", ")}.`);
console.log(`Ingreso demo -> cédula ${DEMO.cedula}, PIN ${DEMO.pin}`);
process.exit(0);
