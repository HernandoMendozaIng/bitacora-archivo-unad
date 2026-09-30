// Pruebas de los informes: periodos, parrafos y avance por vigencia.
// Se corren con `npm test`.

import { describe, expect, it } from "vitest";
import type { Caja } from "./types";
import {
  agruparPorPeriodo,
  avancePorGrupo,
  gruposTrabajados,
  idCaja,
  mismaCaja,
  cajasEnProceso,
  ordenarRecientes,
  parrafoPeriodo,
  periodosConTrabajo,
  resumenPeriodo,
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

describe("agruparPorPeriodo", () => {
  it("reporta cada caja en la semana en que se termino", () => {
    // Empezo el sabado de una semana y se termino el martes de la siguiente.
    const cajas = [caja("1", 10, "2026-09-19", "2026-09-22")];
    const semanas = agruparPorPeriodo("semanal", cajas);
    expect([...semanas.keys()]).toEqual(["2026-09-21"]);
  });

  it("deja por fuera las cajas en curso", () => {
    const semanas = agruparPorPeriodo("semanal", [caja("1", 10, "2026-09-21", null)]);
    expect(semanas.size).toBe(0);
  });

  it("junta en la misma semana las cajas de lunes a sabado", () => {
    const semanas = agruparPorPeriodo("semanal", [
      caja("1", 10, "2026-09-21", "2026-09-21"),
      caja("2", 12, "2026-09-22", "2026-09-26"),
      caja("3", 8, "2026-09-26", "2026-09-28"),
    ]);
    expect(semanas.get("2026-09-21")?.map((c) => c.numero)).toEqual(["1", "2"]);
    expect(semanas.get("2026-09-28")?.map((c) => c.numero)).toEqual(["3"]);
  });
});

describe("resumenPeriodo", () => {
  it("va de lunes a sabado y suma carpetas y cajas", () => {
    const r = resumenPeriodo("semanal", "2026-09-21", [
      caja("1", 10, "2026-09-21", "2026-09-22"),
      caja("2", 15, "2026-09-22", "2026-09-24"),
    ]);
    expect(r.hasta).toBe("2026-09-26");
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

describe("periodosConTrabajo", () => {
  it("incluye solo semanas con alguna caja abierta, de la mas reciente a la mas vieja", () => {
    expect(periodosConTrabajo("semanal", reales, "2026-09-23")).toEqual([
      "2026-09-21",
      "2026-09-14",
      "2026-08-24",
      "2026-08-17",
    ]);
  });

  it("no devuelve nada si no hay cajas", () => {
    expect(periodosConTrabajo("semanal", [], "2026-09-23")).toEqual([]);
  });
});

describe("cajasEnProceso", () => {
  it("toma las que seguian abiertas al terminar la semana", () => {
    expect(cajasEnProceso("semanal", "2026-08-17", reales).map((c) => c.numero)).toEqual(["5"]);
    expect(cajasEnProceso("semanal", "2026-09-21", reales).map((c) => c.numero)).toEqual(["12"]);
    expect(cajasEnProceso("semanal", "2026-08-24", reales)).toEqual([]);
  });
});

describe("parrafoPeriodo", () => {
  it("resume cajas, carpetas, promedio, vigencia y lo que queda en proceso", () => {
    const lunes = "2026-08-17";
    const terminadas = reales.filter((c) => c.numero === "3" || c.numero === "4");
    const texto = parrafoPeriodo(resumenPeriodo("semanal", lunes, terminadas), cajasEnProceso("semanal", lunes, reales), false);
    expect(texto).toBe(
      "Durante la semana del 17 al 22 de agosto de 2026 se culminó la revisión y organización de " +
        "2 cajas (3 y 4) del archivo, para un total de 54 carpetas, con un promedio de 27 carpetas por caja. " +
        "Los expedientes intervenidos corresponden a la vigencia 2021 y se encuentran clasificados como inactivos. " +
        "Al cierre de la semana, la caja 5 (30 carpetas) continúa en proceso y se reportará en la semana en que se culmine.",
    );
  });

  it("explica una semana sin cajas cerradas", () => {
    const lunes = "2026-09-21";
    const texto = parrafoPeriodo(resumenPeriodo("semanal", lunes, []), cajasEnProceso("semanal", lunes, reales), true);
    expect(texto).toContain("en este periodo no se culminaron cajas");
    expect(texto).toContain("A la fecha de este informe, la caja 12 (28 carpetas) continúa en proceso");
  });
});

describe("periodos quincenal y mensual", () => {
  it("agrupa por quincena del 1 al 15 y del 16 al fin de mes", () => {
    const grupos = agruparPorPeriodo("quincenal", reales);
    expect([...grupos.keys()].sort()).toEqual(["2026-08-16"]);
    const cortes = agruparPorPeriodo("quincenal", [
      caja("1", 10, "2026-09-10", "2026-09-15"),
      caja("2", 10, "2026-09-15", "2026-09-16"),
    ]);
    expect(cortes.get("2026-09-01")?.map((c) => c.numero)).toEqual(["1"]);
    expect(cortes.get("2026-09-16")?.map((c) => c.numero)).toEqual(["2"]);
  });

  it("lista quincenas y meses con trabajo, del mas reciente al mas viejo", () => {
    expect(periodosConTrabajo("quincenal", reales, "2026-09-23")).toEqual(["2026-09-16", "2026-09-01", "2026-08-16"]);
    expect(periodosConTrabajo("mensual", reales, "2026-09-23")).toEqual(["2026-09-01", "2026-08-01"]);
  });

  it("deja en proceso lo que seguia abierto al cierre del mes", () => {
    expect(cajasEnProceso("mensual", "2026-08-01", reales)).toEqual([]);
    expect(cajasEnProceso("mensual", "2026-09-01", reales).map((c) => c.numero)).toEqual(["12"]);
    expect(cajasEnProceso("quincenal", "2026-09-01", reales).map((c) => c.numero)).toEqual(["12"]);
  });

  it("redacta el parrafo del mes", () => {
    const texto = parrafoPeriodo(
      resumenPeriodo("mensual", "2026-08-01", reales.filter((c) => c.fechaFin)),
      [],
      false,
    );
    expect(texto).toMatch(/^Durante el mes de agosto de 2026 se culminó la revisión y organización de 4 cajas \(3, 4, 5 y 6\)/);
  });

  it("habla del cierre de la quincena para lo que sigue abierto", () => {
    const desde = "2026-09-01";
    const texto = parrafoPeriodo(resumenPeriodo("quincenal", desde, []), cajasEnProceso("quincenal", desde, reales), false);
    expect(texto).toContain("Durante la quincena del 1 al 15 de septiembre de 2026");
    expect(texto).toContain("Al cierre de la quincena, la caja 12");
    expect(texto).toContain("se reportará en la quincena en que se culmine");
  });
});

describe("avancePorGrupo", () => {
  const mezcla = [
    ...reales,
    { ...caja("20", 25, "2026-09-01", "2026-09-02"), anioDocumentos: 2022 },
    { ...caja("21", 25, "2026-09-01", "2026-09-03"), anioDocumentos: null },
    { ...caja("22", 25, "2026-09-03", "2026-09-04"), clasificacion: "ACTIVA" },
  ];
  const meta = (anio: number, clasificacion: "ACTIVA" | "INACTIVA" | null, cajas: number) => ({ anio, clasificacion, cajas });

  it("detecta vigencia y clasificacion, del año mas nuevo al mas viejo", () => {
    expect(gruposTrabajados(mezcla)).toEqual([
      { anio: 2022, clasificacion: "INACTIVA" },
      { anio: 2021, clasificacion: "ACTIVA" },
      { anio: 2021, clasificacion: "INACTIVA" },
    ]);
  });

  it("incluye los grupos que solo tienen meta e ignora metas sin clasificacion", () => {
    expect(gruposTrabajados([], [meta(2023, "ACTIVA", 5), meta(2024, null, 5)])).toEqual([
      { anio: 2023, clasificacion: "ACTIVA" },
    ]);
  });

  it("calcula el porcentaje solo si se conoce el total de ese año y clasificacion", () => {
    expect(avancePorGrupo(mezcla, [meta(2021, "INACTIVA", 13), meta(2021, null, 99)])).toEqual([
      { anio: 2022, clasificacion: "INACTIVA", asignadas: null, culminadas: 1, enCurso: 0, porcentaje: null },
      { anio: 2021, clasificacion: "ACTIVA", asignadas: null, culminadas: 1, enCurso: 0, porcentaje: null },
      { anio: 2021, clasificacion: "INACTIVA", asignadas: 13, culminadas: 4, enCurso: 1, porcentaje: 30 },
    ]);
  });

  it("redondea hacia abajo para no marcar 100 % antes de tiempo", () => {
    const casi = Array.from({ length: 12 }, (_, i) => caja(String(i + 1), 10, "2026-09-01", "2026-09-02"));
    expect(avancePorGrupo(casi, [meta(2021, "INACTIVA", 13)])[0].porcentaje).toBe(92);
  });

  it("cuenta solo lo cerrado hasta la fecha de corte", () => {
    const [a] = avancePorGrupo(reales, [meta(2021, "INACTIVA", 13)], [{ anio: 2021, clasificacion: "INACTIVA" }], "2026-08-22");
    expect(a).toMatchObject({ culminadas: 2, enCurso: 1, porcentaje: 15 });
  });

  it("agrega el avance al parrafo del informe", () => {
    const texto = parrafoPeriodo(
      resumenPeriodo("mensual", "2026-08-01", reales.filter((c) => c.fechaFin)),
      [],
      false,
      avancePorGrupo(mezcla, [meta(2021, "INACTIVA", 13), meta(2022, "INACTIVA", 10)], [
        { anio: 2021, clasificacion: "INACTIVA" },
        { anio: 2022, clasificacion: "INACTIVA" },
      ]),
    );
    expect(texto).toContain(
      "En cuanto al avance por vigencia, de la vigencia 2021 (inactivos) se han culminado 4 de las 13 cajas asignadas (30 %) " +
        "y de la vigencia 2022 (inactivos), 1 de las 10 (10 %).",
    );
  });
});

describe("identidad de una caja", () => {
  it("usa numero, año y clasificacion en el id", () => {
    expect(idCaja("3", 2021, "INACTIVA")).toBe("3_2021_INACTIVA");
    expect(idCaja("3", null, "INACTIVA")).toBe("3");
  });

  it("el mismo numero de otra vigencia o clasificacion es otra caja", () => {
    const a = caja("3", 10, "2026-09-01", null);
    expect(mismaCaja(a, { ...a, carpetas: 99 })).toBe(true);
    expect(mismaCaja(a, { ...a, anioDocumentos: 2022 })).toBe(false);
    expect(mismaCaja(a, { ...a, clasificacion: "ACTIVA" })).toBe(false);
  });
});
