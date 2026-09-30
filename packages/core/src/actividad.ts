import { claveLunes, sumarDias } from "./date";

// Actividad para el tablero del Director y de RyC: eventos con fecha, un
// valor (carpetas culminadas, expedientes gestionados) y quien los hizo.
export interface Evento {
  fecha: string; // YYYY-MM-DD
  valor: number;
  quien: string;
}

// Suma los valores de los eventos de cada dia: fecha -> total.
export function sumarPorDia(eventos: Evento[]): Map<string, number> {
  const dias = new Map<string, number>();
  for (const e of eventos) dias.set(e.fecha, (dias.get(e.fecha) ?? 0) + e.valor);
  return dias;
}

// Las semanas del mapa de actividad, de lunes a domingo, terminando en la
// semana de "hasta". Cada semana trae sus 7 fechas.
export function semanasHasta(hasta: string, semanas: number): string[][] {
  const ultimoLunes = claveLunes(hasta);
  return Array.from({ length: semanas }, (_, i) => {
    const lunes = sumarDias(ultimoLunes, -7 * (semanas - 1 - i));
    return Array.from({ length: 7 }, (_, d) => sumarDias(lunes, d));
  });
}

// Cuatro niveles de intensidad (mas cero), por cuartiles de los dias con
// actividad: asi un dia "normal" no se ve igual de oscuro que el mejor dia.
export function nivelesCalor(valores: number[]): (v: number) => 0 | 1 | 2 | 3 | 4 {
  const conDatos = valores.filter((v) => v > 0).sort((a, b) => a - b);
  if (!conDatos.length) return () => 0;
  const q = (p: number) => conDatos[Math.floor(p * (conDatos.length - 1))];
  const [c1, c2, c3] = [q(0.25), q(0.5), q(0.75)];
  return (v) => (v <= 0 ? 0 : v <= c1 ? 1 : v <= c2 ? 2 : v <= c3 ? 3 : 4);
}

// Lo hecho en una semana: el total y cuanto aporto cada persona.
export interface Semana {
  lunes: string;
  total: number;
  porQuien: Record<string, number>;
}

// Totales de las ultimas N semanas (hasta la de "hasta"), por persona.
export function sumaPorSemana(eventos: Evento[], semanas: number, hasta: string): Semana[] {
  const lunesLista = semanasHasta(hasta, semanas).map((s) => s[0]);
  const porLunes = new Map<string, Semana>(lunesLista.map((l) => [l, { lunes: l, total: 0, porQuien: {} }]));
  for (const e of eventos) {
    const s = porLunes.get(claveLunes(e.fecha));
    if (!s) continue;
    s.total += e.valor;
    s.porQuien[e.quien] = (s.porQuien[e.quien] ?? 0) + e.valor;
  }
  return lunesLista.map((l) => porLunes.get(l)!);
}

// Dias seguidos con actividad hasta hoy (o hasta ayer, si hoy aun no hay).
// Los domingos no cuentan ni cortan la racha: no se archiva.
export function rachaDias(dias: Map<string, number>, hoy: string): number {
  let fecha = (dias.get(hoy) ?? 0) > 0 ? hoy : sumarDias(hoy, -1);
  let racha = 0;
  for (let i = 0; i < 400; i++) {
    const esDomingo = new Date(`${fecha}T00:00:00`).getDay() === 0;
    if (!esDomingo) {
      if ((dias.get(fecha) ?? 0) <= 0) break;
      racha++;
    }
    fecha = sumarDias(fecha, -1);
  }
  return racha;
}
