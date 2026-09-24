import { describe, expect, it } from "vitest";
import type { Caja } from "./types";
import {
  agruparPorSemana,
  cajasEnProceso,
  ordenarRecientes,
  parrafoSemana,
  resumenSemana,
  semanasConTrabajo,
  totalesHistoricos,
} from "./report";

function caja(numero: string, carpetas: number, fechaInicio: string, fechaFin: string | null): Caja {
  return {
    numero,
    carpetas,
    fechaInicio,
    fechaFin,
    estado: fechaFin ? "terminada" : "en_progreso",
    monitorCedula: "123",
    anioDocumentos: 2021,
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

// Las cajas reales de agosto-septiembre, para probar con datos de verdad.
const reales = [
  caja("3", 27, "2026-08-19", "2026-08-20"),
  caja("4", 27, "2026-08-19", "2026-08-21"),
  caja("5", 30, "2026-08-19", "2026-08-25"),
  caja("6", 29, "2026-08-26", "2026-08-27"),
  caja("12", 28, "2026-09-15", null),
];

describe("semanasConTrabajo", () => {
  it("incluye solo semanas con alguna caja abierta, de la mas reciente a la mas vieja", () => {
    expect(semanasConTrabajo(reales, "2026-09-23")).toEqual([
      "2026-09-21",
      "2026-09-14",
      "2026-08-24",
      "2026-08-17",
    ]);
  });

  it("no devuelve nada si no hay cajas", () => {
    expect(semanasConTrabajo([], "2026-09-23")).toEqual([]);
  });
});

describe("cajasEnProceso", () => {
  it("toma las que seguian abiertas al terminar la semana", () => {
    expect(cajasEnProceso("2026-08-17", reales).map((c) => c.numero)).toEqual(["5"]);
    expect(cajasEnProceso("2026-09-21", reales).map((c) => c.numero)).toEqual(["12"]);
    expect(cajasEnProceso("2026-08-24", reales)).toEqual([]);
  });
});

describe("parrafoSemana", () => {
  it("resume cajas, carpetas, promedio, vigencia y lo que queda en proceso", () => {
    const lunes = "2026-08-17";
    const terminadas = reales.filter((c) => c.numero === "3" || c.numero === "4");
    const texto = parrafoSemana(resumenSemana(lunes, terminadas), cajasEnProceso(lunes, reales), false);
    expect(texto).toBe(
      "Durante la semana del 17 al 22 de agosto de 2026 se culminó la revisión y organización de " +
        "2 cajas (3 y 4) del archivo, para un total de 54 carpetas, con un promedio de 27 carpetas por caja. " +
        "Los expedientes intervenidos corresponden a la vigencia 2021 y se encuentran clasificados como inactivos. " +
        "Al cierre de la semana, la caja 5 (30 carpetas) continúa en proceso y se reportará en la semana en que se culmine.",
    );
  });

  it("explica una semana sin cajas cerradas", () => {
    const lunes = "2026-09-21";
    const texto = parrafoSemana(resumenSemana(lunes, []), cajasEnProceso(lunes, reales), true);
    expect(texto).toContain("en este periodo no se culminaron cajas");
    expect(texto).toContain("A la fecha de este informe, la caja 12 (28 carpetas) continúa en proceso");
  });
});
