// Un monitor se identifica solo con su cedula, sin clave. Es lo que me pidieron
// que fuera rapido de usar, asi que la cedula hace las veces de usuario.
// "rol" es la tipologia del monitor (acompañamiento estudiantil, u otra):
// cada quien la escribe al registrarse porque no todos hacen lo mismo.
// "idPublico" es con lo que aparece en el directorio del equipo, para que
// los compañeros se vinculen sin ver la cedula de nadie.
export interface Usuario {
  cedula: string;
  nombre: string;
  rol: string;
  creadoEn: string;
  idPublico?: string;
  // Color con que se resalta en la base lo que organiza (lo elige en su
  // perfil, de la paleta de la app).
  color?: string | null;
}

// Una caja esta abierta (en progreso) o ya se termino.
export type EstadoCaja = "en_progreso" | "terminada";

// Cuando una caja tiene varias jornadas de trabajo, el numero de carpetas
// que guardo es siempre el ultimo que conte, no el primero: al abrir una
// caja a veces calculo mal y corrijo el numero un par de dias despues.
export interface Caja {
  // Id del documento en Firestore (no se guarda como campo). Las cajas
  // viejas tienen como id solo el numero; las nuevas, numero + año +
  // clasificacion, porque el mismo numero se repite entre vigencias.
  id?: string;
  numero: string;
  carpetas: number;
  fechaInicio: string;
  fechaFin: string | null;
  estado: EstadoCaja;
  monitorCedula: string;
  anioDocumentos: number | null;
  clasificacion: string | null;
  // Cuando un compañero ya tenia registrada una caja con el mismo numero,
  // año y clasificacion y confirme que es la misma caja fisica, aqui queda
  // su idPublico: asi el avance conjunto la cuenta una sola vez.
  compartidaCon?: string | null;
}

// Lo minimo de una caja para calcular avances: sirve igual para mis cajas
// que para las que publica un compañero.
export type CajaBase = Pick<Caja, "numero" | "carpetas" | "fechaInicio" | "fechaFin" | "anioDocumentos" | "clasificacion">;

// Lo que el monitor marca al cerrar el dia.
export type AccionDia = "inicio" | "misma" | "terminada";

// Registro del cierre de jornada: lo que marco cada dia (sigo en la misma
// caja o ya la termine). Con esto la app sabe, al dia siguiente, en que
// caja retomar sin que tenga que volver a contar nada.
export interface RegistroDiario {
  fecha: string;
  cajaNumero: string;
  carpetas: number;
  estadoDia: AccionDia;
  siguienteNumero?: string;
  siguienteCarpetas?: number;
  // Ids de documento de la caja y de la siguiente, para que "corregir el
  // registro de hoy" encuentre la caja exacta aunque el numero se repita.
  cajaId?: string;
  siguienteId?: string;
}

// El informe sale por semana (lo de siempre, para el director) pero a
// veces me piden el consolidado de la quincena o del mes.
export type TipoPeriodo = "semanal" | "quincenal" | "mensual";

// Lo que va en un informe: el periodo, sus cajas culminadas y los totales.
export interface ResumenPeriodo {
  tipo: TipoPeriodo;
  desde: string;
  hasta: string;
  cajas: Caja[];
  totalCarpetas: number;
  totalCajas: number;
}

// La clasificacion de una caja: ACTIVA o INACTIVA (por el estado del estudiante).
export type Clasificacion = "ACTIVA" | "INACTIVA";

// Cuantas cajas de cada vigencia (año de los documentos) y clasificacion me
// asignaron. No siempre lo se desde el principio: mientras no lo anote, esa
// vigencia aparece sin porcentaje en vez de con uno inventado.
// Las metas que guarde antes de separar por clasificacion llegan con
// clasificacion null, y la app pide completarlas.
export interface Meta {
  anio: number;
  clasificacion: Clasificacion | null;
  cajas: number;
  // Si la puso Registro y Control, el monitor ya no la puede cambiar.
  asignadaPor?: string | null;
}

// Como va un monitor en un grupo: culminadas, en curso, meta y porcentaje.
export interface AvanceGrupo {
  anio: number;
  clasificacion: Clasificacion;
  asignadas: number | null;
  culminadas: number;
  enCurso: number;
  porcentaje: number | null;
}

// Lo que cada monitor publica para el resto del equipo: sin cedula, solo
// lo necesario para vincularse y armar el informe conjunto.
export interface CajaPublica {
  numero: string;
  carpetas: number;
  fechaInicio: string;
  fechaFin: string | null;
  anioDocumentos: number | null;
  clasificacion: string | null;
  compartidaCon: string | null;
}

// Resumen de un monitor en el directorio del equipo (sin cedula).
export interface MonitorPublico {
  id: string;
  nombre: string;
  tipologia: string;
  firma: boolean;
  color?: string | null;
  metas: Meta[];
  cajas: CajaPublica[];
}

// Quien puede hacer que. "rol" en Usuario es la tipologia del monitor
// (texto libre para los informes); el permiso real va aqui, en "acceso".
// - monitor: su bitacora; ve la base y edita solo lo que le asignen.
// - ryc (Registro y Control): todo, incluso crear usuarios y PIN.
// - director: solo ve monitoreo y metricas.
// - desarrollador: la primera cuenta (Hernando). Puede todo y cambia entre
//   los modos monitor, RyC y director desde su perfil. Nadie mas puede
//   tener este acceso ni quitarselo.
export type Acceso = "monitor" | "ryc" | "director" | "desarrollador";

// Las vistas de la app. El desarrollador elige cual usar; los demas usan
// la de su acceso.
export type Modo = "monitor" | "ryc" | "director";

// Una cuenta de ingreso: a quien pertenece y que acceso tiene.
export interface Cuenta {
  uid: string;
  cedula: string;
  nombre: string;
  acceso: Acceso;
  activo: boolean;
  creadoEn: string;
}

export const NOMBRE_ACCESO: Record<Acceso, string> = {
  monitor: "Monitor",
  ryc: "Registro y Control",
  director: "Director",
  desarrollador: "Desarrollador",
};

// Los accesos que cada quien puede asignar: RyC da monitor o RyC; el
// director (y el desarrollador) solo los asigna el desarrollador.
export const ACCESOS_ASIGNABLES: Acceso[] = ["monitor", "ryc"];
export const ACCESOS_DESARROLLADOR: Acceso[] = ["monitor", "ryc", "director"];

// El PIN es la contraseña de la cuenta: 6 digitos, el minimo que exige
// Firebase para una contraseña.
export function pinValido(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}

// Colores que puede elegir cada monitor: la paleta de las graficas,
// validada para que se distingan tambien con daltonismo.
export const COLORES_MONITOR = [
  { valor: "#1d4f91", nombre: "Azul" },
  { valor: "#eb6834", nombre: "Naranja" },
  { valor: "#1baf7a", nombre: "Verde agua" },
  { valor: "#eda100", nombre: "Amarillo" },
  { valor: "#e87ba4", nombre: "Rosado" },
  { valor: "#008300", nombre: "Verde" },
  { valor: "#4a3aa7", nombre: "Violeta" },
  { valor: "#e34948", nombre: "Rojo" },
];
