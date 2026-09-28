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
}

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

export interface ResumenPeriodo {
  tipo: TipoPeriodo;
  desde: string;
  hasta: string;
  cajas: Caja[];
  totalCarpetas: number;
  totalCajas: number;
}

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
}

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

export interface MonitorPublico {
  id: string;
  nombre: string;
  tipologia: string;
  firma: boolean;
  metas: Meta[];
  cajas: CajaPublica[];
}
