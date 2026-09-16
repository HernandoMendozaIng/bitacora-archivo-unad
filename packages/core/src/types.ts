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

export interface SemanaResumen {
  lunes: string;
  sabado: string;
  cajas: Caja[];
  totalCarpetas: number;
  totalCajas: number;
}
