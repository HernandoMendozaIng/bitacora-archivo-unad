import { describe, expect, it } from "vitest";
import type { Caja } from "./types";
import { agruparPorSemana, resumenSemana, totalesHistoricos } from "./report";

function caja(numero: string, carpetas: number, fechaInicio: string, fechaFin: string | null): Caja {
  return {
    numero,
    carpetas,
    fechaInicio,
    fechaFin,
    estado: fechaFin ? "terminada" : "en_progreso",
    monitorCedula: "123",
    anioDocumentos: null,
    clasificacion: "INACTIVA",
  };
}

describe("agruparPorSemana", () => {
  it("reporta cada caja en la semana en que se termino", () => {
    // Empezo el sabado de una semana y se termino el martes de la siguiente.
    const cajas = [caja("1", 10, "2026-09-19", "2026-09-22")];
    const semanas = agruparPorSemana(cajas);
    expect([...semanas.keys()]).toEqual(["2026-09-21"]);
  });

  it("deja por fuera las cajas en curso", () => {
    const semanas = agruparPorSemana([caja("1", 10, "2026-09-21", null)]);
    expect(semanas.size).toBe(0);
  });

  it("junta en la misma semana las cajas de lunes a sabado", () => {
    const semanas = agruparPorSemana([
      caja("1", 10, "2026-09-21", "2026-09-21"),
      caja("2", 12, "2026-09-22", "2026-09-26"),
      caja("3", 8, "2026-09-26", "2026-09-28"),
    ]);
    expect(semanas.get("2026-09-21")?.map((c) => c.numero)).toEqual(["1", "2"]);
    expect(semanas.get("2026-09-28")?.map((c) => c.numero)).toEqual(["3"]);
  });
});

describe("resumenSemana", () => {
  it("va de lunes a sabado y suma carpetas y cajas", () => {
    const r = resumenSemana("2026-09-21", [
      caja("1", 10, "2026-09-21", "2026-09-22"),
      caja("2", 15, "2026-09-22", "2026-09-24"),
    ]);
    expect(r.sabado).toBe("2026-09-26");
    expect(r.totalCarpetas).toBe(25);
    expect(r.totalCajas).toBe(2);
  });
});

describe("totalesHistoricos", () => {
  it("solo cuenta las cajas terminadas", () => {
    const t = totalesHistoricos([
      caja("1", 10, "2026-09-21", "2026-09-22"),
      caja("2", 99, "2026-09-23", null),
    ]);
    expect(t).toEqual({ totalCarpetas: 10, totalCajas: 1 });
  });
});
