// Pruebas del trabajo en equipo: vinculos, cajas repetidas y avance conjunto.
// Se corren con `npm test`.

import { describe, expect, it } from "vitest";
import type { CajaPublica, MonitorPublico } from "./types";
import { avanceEquipo, gruposVinculados, parrafoEquipo, posiblesDuplicados } from "./equipo";

function caja(numero: string, fechaInicio: string, fechaFin: string | null, extra: Partial<CajaPublica> = {}): CajaPublica {
  return { numero, carpetas: 20, fechaInicio, fechaFin, anioDocumentos: 2021, clasificacion: "INACTIVA", compartidaCon: null, ...extra };
}

function monitor(id: string, nombre: string, cajas: CajaPublica[], meta: number | null): MonitorPublico {
  return {
    id,
    nombre,
    tipologia: "Monitor",
    firma: false,
    metas: meta === null ? [] : [{ anio: 2021, clasificacion: "INACTIVA", cajas: meta }],
    cajas,
  };
}

const hernando = monitor("h", "Hernando", [
  caja("1", "2026-09-01", "2026-09-02"),
  caja("2", "2026-09-03", "2026-09-08"),
  caja("3", "2026-09-21", null),
  caja("50", "2026-09-01", "2026-09-02", { clasificacion: "ACTIVA" }),
], 13);
const laura = monitor("l", "Laura", [
  caja("10", "2026-09-01", "2026-09-04"),
  caja("2", "2026-09-05", "2026-09-10", { compartidaCon: "h" }),
], 10);
const pedro = monitor("p", "Pedro", [caja("30", "2026-09-01", "2026-09-02", { anioDocumentos: 2022 })], null);

describe("gruposVinculados", () => {
  it("vincula solo a quien trabaja el mismo año y la misma clasificacion", () => {
    const grupos = gruposVinculados(hernando, [pedro, laura, hernando]);
    expect(grupos.map((g) => [g.anio, g.clasificacion, g.miembros.map((m) => m.nombre)])).toEqual([
      [2021, "INACTIVA", ["Hernando", "Laura"]],
    ]);
  });

  it("vincula tambien por meta aunque el compañero aun no tenga cajas de ese grupo", () => {
    const nueva = { ...pedro, metas: [{ anio: 2021, clasificacion: "ACTIVA" as const, cajas: 4 }] };
    const grupos = gruposVinculados(hernando, [hernando, nueva]);
    expect(grupos.map((g) => g.clasificacion)).toEqual(["ACTIVA"]);
  });
});

describe("posiblesDuplicados", () => {
  it("avisa si otro monitor tiene la misma caja de la misma vigencia y clasificacion", () => {
    expect(posiblesDuplicados("l", [hernando, laura], "2", 2021, "INACTIVA").map((m) => m.nombre)).toEqual(["Hernando"]);
    expect(posiblesDuplicados("l", [hernando, laura], "2", 2021, "ACTIVA")).toEqual([]);
    expect(posiblesDuplicados("h", [hernando, laura], "1", 2021, "INACTIVA")).toEqual([]);
  });
});

describe("avanceEquipo", () => {
  const [grupo] = gruposVinculados(hernando, [hernando, laura]);

  it("mide a cada uno contra su meta y suma el conjunto contando una vez la caja compartida", () => {
    const a = avanceEquipo(grupo, "mensual", "2026-09-01");
    expect(a.miembros.map((m) => [m.monitor.nombre, m.culminadas, m.asignadas, m.porcentaje, m.aporte])).toEqual([
      ["Hernando", 2, 13, 15, 2],
      ["Laura", 2, 10, 20, 1],
    ]);
    expect(a.conjunto).toEqual({ asignadas: 23, culminadas: 3, porcentaje: 13 });
    expect(a.compartidas).toEqual(["2"]);
    expect(a.periodo).toEqual({ cajas: 3, carpetas: 60 });
  });

  it("deja por fuera del porcentaje conjunto a quien no tiene meta", () => {
    const sinMeta = { ...laura, metas: [] };
    const [g] = gruposVinculados(hernando, [hernando, sinMeta]);
    const a = avanceEquipo(g, "mensual", "2026-09-01");
    // La caja 2 de Hernando vuelve a contar: Laura no suma al conjunto.
    expect(a.conjunto).toEqual({ asignadas: 13, culminadas: 2, porcentaje: 15 });
    expect(a.sinMeta.map((m) => m.nombre)).toEqual(["Laura"]);
  });

  it("si los dos marcaron la misma caja, igual cuenta una sola vez", () => {
    const h2 = { ...hernando, cajas: hernando.cajas.map((c) => (c.numero === "2" ? { ...c, compartidaCon: "l" } : c)) };
    const [g] = gruposVinculados(h2, [h2, laura]);
    expect(avanceEquipo(g, "mensual", "2026-09-01").conjunto.culminadas).toBe(3);
  });

  it("toma el avance al cierre del periodo", () => {
    const a = avanceEquipo(grupo, "semanal", "2026-08-31");
    expect(a.miembros.map((m) => m.culminadas)).toEqual([1, 1]);
    expect(a.periodo.cajas).toBe(2);
  });

  it("explica el grupo en texto", () => {
    const texto = parrafoEquipo(avanceEquipo(grupo, "mensual", "2026-09-01"), "mensual", "2026-09-01");
    expect(texto).toBe(
      "En la vigencia 2021 (expedientes inactivos) trabajan 2 monitores: Hernando y Laura. " +
        "Hernando lleva 2 de 13 cajas asignadas (15 %) y Laura lleva 2 de 10 cajas asignadas (20 %). " +
        "En conjunto, el grupo ha culminado 3 de 23 cajas asignadas (13 %). " +
        "La caja 2 fue trabajada por más de un monitor y se cuenta una sola vez en el total del grupo. " +
        "Durante el mes de septiembre de 2026 el grupo culminó 3 cajas, para un total de 60 carpetas.",
    );
  });
});
