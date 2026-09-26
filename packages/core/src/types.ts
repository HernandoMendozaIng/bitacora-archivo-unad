// Un monitor se identifica solo con su cedula, sin clave. Es lo que me pidieron
// que fuera rapido de usar, asi que la cedula hace las veces de usuario.
export interface Usuario {
  cedula: string;
  nombre: string;
  rol: string;
  creadoEn: string;
}

export type EstadoCaja = "en_progreso" | "terminada";

// Cuando una caja tiene varias jornadas de trabajo, el numero de carpetas
// que guardo es siempre el ultimo que conte, no el primero: al abrir una
// caja a veces calculo mal y corrijo el numero un par de dias despues.
export interface Caja {
  numero: string;
  carpetas: number;
  fechaInicio: string;
  fechaFin: string | null;
  estado: EstadoCaja;
  monitorCedula: string;
  anioDocumentos: number | null;
  clasificacion: string | null;
}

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
}

// El informe sale por semana (lo de siempre, para el director) pero a
// veces me piden el consolidado de la quincena o del mes.
export type TipoPeriodo = "semanal" | "quincenal" | "mensual";

export interface ResumenPeriodo {
  tipo: TipoPeriodo;
  desde: string;
  hasta: string;
  cajas: Caja[];
  totalCarpetas: number;
  totalCajas: number;
}

// Cuantas cajas de cada vigencia (año de los documentos) me asignaron.
// No siempre lo se desde el principio: mientras no lo anote, el año
// aparece sin porcentaje en vez de con uno inventado.
export interface MetaAnio {
  anio: number;
  cajas: number;
}

export type MetasPorAnio = Record<number, number>;

export interface AvanceAnio {
  anio: number;
  asignadas: number | null;
  culminadas: number;
  enCurso: number;
  porcentaje: number | null;
}
