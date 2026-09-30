// Pruebas de las utilidades de texto.
// Se corren con `npm test`.

import { describe, expect, it } from "vitest";
import { mayuscula, nombreArchivo, paraBuscar, sinTildes } from "./texto";

describe("texto", () => {
  it("pone mayuscula inicial", () => {
    expect(mayuscula("semana del 1")).toBe("Semana del 1");
  });

  it("quita tildes sin cambiar el largo", () => {
    expect(sinTildes("Álvarez Muñoz")).toBe("Alvarez Munoz");
    expect(sinTildes("cédula").length).toBe("cédula".length);
  });

  it("compara al buscar sin tildes ni mayusculas", () => {
    expect(paraBuscar("  ÁLVAREZ   Santana ")).toBe("alvarez santana");
  });

  it("arma nombres de archivo", () => {
    expect(nombreArchivo("María Pérez Gómez")).toBe("maria-perez-gomez");
  });
});
