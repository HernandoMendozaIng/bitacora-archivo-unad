// Pruebas del tablero de inicio: semanas, niveles del mapa y racha.
// Se corren con `npm test`.

import { describe, expect, it } from "vitest";
import { nivelesCalor, rachaDias, semanasHasta, sumaPorSemana, sumarPorDia } from "./actividad";

describe("semanasHasta", () => {
  it("arma semanas de lunes a domingo terminando en la semana pedida", () => {
    const s = semanasHasta("2026-09-30", 2);
    expect(s[0][0]).toBe("2026-09-21");
    expect(s[1]).toEqual(["2026-09-28", "2026-09-29", "2026-09-30", "2026-10-01", "2026-10-02", "2026-10-03", "2026-10-04"]);
  });
});

describe("nivelesCalor", () => {
  it("reparte los dias con actividad en cuatro niveles y deja el cero aparte", () => {
    const nivel = nivelesCalor([0, 10, 20, 30, 40, 50, 60, 70, 80]);
    expect([0, 10, 30, 50, 80].map(nivel)).toEqual([0, 1, 2, 3, 4]);
    expect(nivelesCalor([0, 0])(5)).toBe(0);
  });
});

describe("sumaPorSemana", () => {
  it("suma por semana y por persona, ignorando lo que queda fuera", () => {
    const s = sumaPorSemana(
      [
        { fecha: "2026-09-22", valor: 28, quien: "Ana" },
        { fecha: "2026-09-24", valor: 25, quien: "Luis" },
        { fecha: "2026-09-29", valor: 30, quien: "Ana" },
        { fecha: "2026-01-01", valor: 99, quien: "Ana" },
      ],
      2,
      "2026-09-30",
    );
    expect(s).toEqual([
      { lunes: "2026-09-21", total: 53, porQuien: { Ana: 28, Luis: 25 } },
      { lunes: "2026-09-28", total: 30, porQuien: { Ana: 30 } },
    ]);
  });
});

describe("rachaDias", () => {
  it("cuenta dias seguidos con actividad saltando los domingos", () => {
    const dias = sumarPorDia(
      ["2026-09-25", "2026-09-26", "2026-09-28", "2026-09-29"].map((fecha) => ({ fecha, valor: 1, quien: "A" })),
    );
    // Vie 25, sab 26, (dom 27 no cuenta), lun 28, mar 29 -> 4; el mie 30 aun sin actividad.
    expect(rachaDias(dias, "2026-09-30")).toBe(4);
    expect(rachaDias(dias, "2026-10-02")).toBe(0);
  });
});
