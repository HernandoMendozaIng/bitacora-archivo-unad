import type { GrupoEquipo, TipoPeriodo } from "@bitacora/core";
import { avanceEquipo, claveGrupo, nombreGrupo, nombrePeriodo, parrafoEquipo } from "@bitacora/core";

// Un color por monitor, en orden fijo (yo primero) y el mismo en todos los
// grupos de la hoja: asi "naranja" es la misma persona en toda la pagina.
// Es la paleta categorica validada para daltonismo, con el azul de la UNAD
// en el primer lugar. Cada barra lleva el nombre y la cifra al lado, porque
// varios de estos colores no alcanzan contraste suficiente por si solos.
const COLORES = ["#1d4f91", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#4a3aa7", "#e34948"];
const SIN_COLOR = "#75839a";

interface Props {
  grupos: GrupoEquipo[];
  tipo: TipoPeriodo;
  desde: string;
}

// El cuerpo del informe conjunto: una seccion por grupo con sus barras,
// su parrafo y su tabla por monitor.
export function HojaConjunta({ grupos, tipo, desde }: Props) {
  const color = new Map<string, string>();
  for (const g of grupos) {
    for (const m of g.miembros) if (!color.has(m.id)) color.set(m.id, COLORES[color.size] ?? SIN_COLOR);
  }
  const avances = grupos.map((g) => avanceEquipo(g, tipo, desde));
  const nombre = nombrePeriodo(tipo);
  const totalCajas = avances.reduce((s, a) => s + a.periodo.cajas, 0);
  const totalCarpetas = avances.reduce((s, a) => s + a.periodo.carpetas, 0);

  return (
    <>
      <div className="reporte-monitor">
        <div className="campo">
          <span className="k">Monitores</span>
          <span className="v">{color.size}</span>
        </div>
        <div className="campo">
          <span className="k">{avances.length === 1 ? "Vigencia" : "Vigencias"}</span>
          <span className="v">{avances.map((a) => nombreGrupo(a)).join(", ")}</span>
        </div>
      </div>

      {avances.map((a) => (
        <div className="reporte-seccion" key={claveGrupo(a)}>
          <h2>Vigencia {nombreGrupo(a)}</h2>
          <p className="reporte-parrafo">{parrafoEquipo(a, tipo, desde)}</p>

          <div className="grafica-equipo" role="img" aria-label={`Avance de la vigencia ${nombreGrupo(a)} por monitor y en conjunto`}>
            {a.miembros.map((m) => (
              <div className="fila" key={m.monitor.id}>
                <span className="quien">
                  <span className="muestra" style={{ background: color.get(m.monitor.id) }} />
                  {m.monitor.nombre}
                </span>
                <span className="pista">
                  {m.porcentaje !== null && (
                    <span
                      className="relleno"
                      style={{ width: `${Math.min(100, m.porcentaje)}%`, background: color.get(m.monitor.id) }}
                    />
                  )}
                </span>
                <span className="cifra">
                  {m.asignadas !== null ? (
                    <>
                      {m.culminadas} de {m.asignadas} · <strong>{m.porcentaje} %</strong>
                    </>
                  ) : (
                    <em>{m.culminadas} {m.culminadas === 1 ? "culminada" : "culminadas"} · sin meta</em>
                  )}
                </span>
              </div>
            ))}
            <div className="fila conjunto">
              <span className="quien">En conjunto</span>
              <span className="pista apilada">
                {a.conjunto.asignadas > 0 &&
                  a.miembros
                    .filter((m) => m.asignadas !== null && m.aporte > 0)
                    .map((m) => (
                      <span
                        key={m.monitor.id}
                        className="segmento"
                        style={{
                          width: `${(Math.min(m.aporte, a.conjunto.asignadas) / a.conjunto.asignadas) * 100}%`,
                          background: color.get(m.monitor.id),
                        }}
                      />
                    ))}
              </span>
              <span className="cifra">
                {a.conjunto.porcentaje !== null ? (
                  <>
                    {a.conjunto.culminadas} de {a.conjunto.asignadas} · <strong>{a.conjunto.porcentaje} %</strong>
                  </>
                ) : (
                  <em>Sin metas registradas</em>
                )}
              </span>
            </div>
          </div>

          <table className="reporte-tabla">
            <thead>
              <tr>
                <th>Monitor</th>
                <th className="der">Culminadas en {tipo === "mensual" ? "el" : "la"} {nombre}</th>
                <th className="der">Carpetas en {tipo === "mensual" ? "el" : "la"} {nombre}</th>
                <th className="der">Culminadas a la fecha</th>
                <th className="der">Asignadas</th>
              </tr>
            </thead>
            <tbody>
              {a.miembros.map((m) => (
                <tr key={m.monitor.id}>
                  <td>
                    {m.monitor.nombre}
                    {m.periodo.cajas.length > 0 && (
                      <span className="cajas-periodo">
                        {" "}
                        · {m.periodo.cajas.length === 1 ? "caja" : "cajas"} {m.periodo.cajas.map((c) => c.numero).join(", ")}
                      </span>
                    )}
                  </td>
                  <td className="der">{m.periodo.cajas.length}</td>
                  <td className="der">{m.periodo.carpetas}</td>
                  <td className="der">{m.culminadas}</td>
                  <td className={m.asignadas === null ? "sin-meta der" : "der"}>{m.asignadas ?? "Sin definir"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}

      <div className="reporte-totales">
        <div className="t principal">
          <span className="k">Carpetas culminadas del grupo</span>
          <span className="v">{totalCarpetas}</span>
        </div>
        <div className="t">
          <span className="k">Cajas culminadas del grupo</span>
          <span className="v">{totalCajas}</span>
        </div>
        <div className="t">
          <span className="k">Avance conjunto</span>
          <span className="v chico">
            {avances
              .map((a) => `${nombreGrupo(a)}: ${a.conjunto.porcentaje !== null ? `${a.conjunto.porcentaje} %` : "sin metas"}`)
              .join(" · ")}
          </span>
        </div>
      </div>
    </>
  );
}
