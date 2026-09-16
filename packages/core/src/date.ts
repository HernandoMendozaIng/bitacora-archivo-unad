// Fechas en texto plano (YYYY-MM-DD), sin horas ni zona horaria de por medio.
// Con cajas y jornadas de trabajo no necesito mas precision que el dia, y asi
// me evito los corrimientos de un dia que da JS cuando mezcla fechas con UTC.

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export function hoyStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function aFechaLocal(fecha: string): Date {
  return new Date(`${fecha}T00:00:00`);
}

export function formatoLargo(fecha: string): string {
  return aFechaLocal(fecha).toLocaleDateString("es-CO", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function formatoCorto(fecha: string): string {
  return aFechaLocal(fecha).toLocaleDateString("es-CO", {
    day: "numeric",
    month: "short",
  });
}

export function diasEntreInclusive(a: string, b: string): number {
  const ms = aFechaLocal(b).getTime() - aFechaLocal(a).getTime();
  return Math.round(ms / 86400000) + 1;
}

export function sumarDias(fecha: string, n: number): string {
  const d = aFechaLocal(fecha);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// La semana de trabajo va de lunes a sabado (los domingos no archivamos),
// asi que el informe semanal siempre corre de este lunes a este sabado.
export function claveLunes(fecha: string): string {
  const d = aFechaLocal(fecha);
  const dia = d.getDay();
  const diff = dia === 0 ? -6 : 1 - dia;
  d.setDate(d.getDate() + diff);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function esSabado(fecha: string): boolean {
  return aFechaLocal(fecha).getDay() === 6;
}
