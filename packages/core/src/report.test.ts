import { describe, expect, it } from "vitest";
import type { Caja } from "./types";
import { agruparPorSemana, ordenarRecientes, resumenSemana, totalesHistoricos } from "./report";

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

describe("ordenarRecientes", () => {
  it("pone la caja en curso arriba y luego de la mas reciente a la mas vieja", () => {
    const orden = ordenarRecientes([
      caja("3", 27, "2026-08-19", "2026-08-20"),
      caja("12", 28, "2026-09-15", null),
      caja("5", 30, "2026-08-19", "2026-08-25"),
      caja("4", 27, "2026-08-19", "2026-08-21"),
      caja("10", 27, "2026-09-08", "2026-09-11"),
    ]).map((c) => c.numero);
    expect(orden).toEqual(["12", "10", "5", "4", "3"]);
  });

  it("desempata por numero de caja como numero, no como texto", () => {
    const orden = ordenarRecientes([
      caja("9", 31, "2026-09-04", "2026-09-08"),
      caja("10", 27, "2026-09-04", "2026-09-08"),
    ]).map((c) => c.numero);
    expect(orden).toEqual(["10", "9"]);
  });
});
