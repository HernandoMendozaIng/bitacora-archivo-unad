import { describe, expect, it } from "vitest";
import { claveLunes, diasEntreInclusive, esSabado, sumarDias } from "./date";

describe("claveLunes", () => {
  it("devuelve el mismo dia si ya es lunes", () => {
    expect(claveLunes("2026-09-21")).toBe("2026-09-21");
  });

  it("lleva cualquier dia de lunes a sabado a su lunes", () => {
    expect(claveLunes("2026-09-23")).toBe("2026-09-21");
    expect(claveLunes("2026-09-26")).toBe("2026-09-21");
  });

  it("manda el domingo al lunes anterior, no al siguiente", () => {
    expect(claveLunes("2026-09-27")).toBe("2026-09-21");
  });

  it("cruza cambios de mes y de año", () => {
    expect(claveLunes("2026-10-01")).toBe("2026-09-28");
    expect(claveLunes("2027-01-02")).toBe("2026-12-28");
  });
});

describe("sumarDias", () => {
  it("suma y resta cruzando meses", () => {
    expect(sumarDias("2026-09-28", 5)).toBe("2026-10-03");
    expect(sumarDias("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("diasEntreInclusive", () => {
  it("cuenta el mismo dia como 1", () => {
    expect(diasEntreInclusive("2026-09-23", "2026-09-23")).toBe(1);
  });

  it("cuenta ambos extremos", () => {
    expect(diasEntreInclusive("2026-09-21", "2026-09-26")).toBe(6);
  });
});

describe("esSabado", () => {
  it("reconoce el sabado y solo el sabado", () => {
    expect(esSabado("2026-09-26")).toBe(true);
    expect(esSabado("2026-09-25")).toBe(false);
    expect(esSabado("2026-09-27")).toBe(false);
  });
});
