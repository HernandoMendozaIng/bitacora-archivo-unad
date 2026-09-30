// Pruebas de semanas, quincenas y meses.
// Se corren con `npm test`.

import { describe, expect, it } from "vitest";
import { cierrePeriodo, descripcionPeriodo, finPeriodo, inicioPeriodo, siguientePeriodo } from "./periodo";

describe("inicioPeriodo", () => {
  it("parte la quincena el 15", () => {
    expect(inicioPeriodo("quincenal", "2026-09-15")).toBe("2026-09-01");
    expect(inicioPeriodo("quincenal", "2026-09-16")).toBe("2026-09-16");
    expect(inicioPeriodo("quincenal", "2026-09-30")).toBe("2026-09-16");
  });

  it("lleva cualquier dia al 1 del mes", () => {
    expect(inicioPeriodo("mensual", "2026-09-23")).toBe("2026-09-01");
  });
});

describe("siguientePeriodo y cierre", () => {
  it("avanza quincena por quincena cruzando meses y años", () => {
    expect(siguientePeriodo("quincenal", "2026-09-01")).toBe("2026-09-16");
    expect(siguientePeriodo("quincenal", "2026-12-16")).toBe("2027-01-01");
    expect(cierrePeriodo("quincenal", "2026-02-16")).toBe("2026-02-28");
  });

  it("cierra la semana el domingo pero la reporta hasta el sabado", () => {
    expect(cierrePeriodo("semanal", "2026-09-21")).toBe("2026-09-27");
    expect(finPeriodo("semanal", "2026-09-21")).toBe("2026-09-26");
  });
});

describe("descripcionPeriodo", () => {
  it("nombra cada periodo como en un informe", () => {
    expect(descripcionPeriodo("semanal", "2026-09-21")).toBe("la semana del 21 al 26 de septiembre de 2026");
    expect(descripcionPeriodo("quincenal", "2026-09-16")).toBe("la quincena del 16 al 30 de septiembre de 2026");
    expect(descripcionPeriodo("mensual", "2026-09-01", false)).toBe("mes de septiembre de 2026");
  });
});
