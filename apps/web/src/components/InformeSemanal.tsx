import { useRef, useState } from "react";
import { toPng } from "html-to-image";
import type { Caja, Usuario } from "@bitacora/core";
import { agruparPorSemana, claveLunes, formatoCorto, formatoLargo, hoyStr, resumenSemana, sumarDias } from "@bitacora/core";
import "../styles/reporte.css";

interface Props {
  usuario: Usuario;
  cajas: Caja[];
  cajaActiva: Caja | null;
}

// El director no entra a la app: lo que recibe es esta hoja convertida en
// PNG, asi que la armo como si fuera a imprimirse -ancho fijo, todo visible
// sin scroll, con el logo de la UNAD arriba para que se vea institucional.
export function InformeSemanal({ usuario, cajas, cajaActiva }: Props) {
  const semanas = agruparPorSemana(cajas);
  const lunesActual = claveLunes(hoyStr());
  const [lunesElegido, setLunesElegido] = useState(lunesActual);
  const hojaRef = useRef<HTMLDivElement>(null);
  const [descargando, setDescargando] = useState(false);

  const cajasSemana = semanas.get(lunesElegido) ?? [];
  const resumen = resumenSemana(lunesElegido, cajasSemana);
  const esSemanaActual = lunesElegido === lunesActual;

  async function descargarPng() {
    if (!hojaRef.current) return;
    setDescargando(true);
    try {
      // Espero a que las fuentes esten listas para que el PNG no salga con
      // la tipografia de reserva del sistema en vez de la que diseñe.
      await document.fonts.ready;
      const dataUrl = await toPng(hojaRef.current, { pixelRatio: 2, cacheBust: true });
      const enlace = document.createElement("a");
      enlace.download = `informe-semanal-${usuario.cedula}-${resumen.lunes}.png`;
      enlace.href = dataUrl;
      enlace.click();
    } finally {
      setDescargando(false);
    }
  }

  return (
    <div>
      <div className="field-row" style={{ marginBottom: 16, alignItems: "center" }}>
        <button className="btn-secondary" onClick={() => setLunesElegido(sumarDias(lunesElegido, -7))}>
          ← Semana anterior
        </button>
        <button
          className="btn-secondary"
          disabled={esSemanaActual}
          onClick={() => setLunesElegido(sumarDias(lunesElegido, 7))}
        >
          Semana siguiente →
        </button>
        <button className="btn-primary" onClick={descargarPng} disabled={descargando} style={{ marginLeft: "auto" }}>
          {descargando ? "Generando…" : "Descargar como imagen"}
        </button>
      </div>

      <div className="reporte-hoja" ref={hojaRef}>
        <div className="reporte-encabezado">
          <img className="reporte-logo" src="/logo-unad.png" alt="UNAD" />
          <div className="reporte-titulo">
            <div className="eyebrow">Informe semanal de archivo</div>
            <h1>Bitácora de Cajas</h1>
            <div className="rango">
              Semana del {formatoCorto(resumen.lunes)} al {formatoCorto(resumen.sabado)}
              {esSemanaActual && " (en curso)"}
            </div>
          </div>
        </div>

        <div className="reporte-monitor">
          <div className="campo">
            <span className="k">Nombre</span>
            <span className="v">{usuario.nombre}</span>
          </div>
          <div className="campo">
            <span className="k">Rol</span>
            <span className="v">{usuario.rol}</span>
          </div>
          <div className="campo">
            <span className="k">Cédula</span>
            <span className="v">{usuario.cedula}</span>
          </div>
        </div>

        {cajasSemana.length > 0 ? (
          <table className="reporte-tabla">
            <thead>
              <tr>
                <th>Caja</th>
                <th>Carpetas</th>
                <th>Inicio</th>
                <th>Fin</th>
                <th className="texto">Año doc.</th>
                <th className="texto">Clasificación</th>
              </tr>
            </thead>
            <tbody>
              {[...cajasSemana]
                .sort((a, b) => (a.fechaFin ?? "").localeCompare(b.fechaFin ?? ""))
                .map((caja) => (
                  <tr key={caja.numero}>
                    <td>{caja.numero}</td>
                    <td>{caja.carpetas}</td>
                    <td>{formatoCorto(caja.fechaInicio)}</td>
                    <td>{caja.fechaFin ? formatoCorto(caja.fechaFin) : "—"}</td>
                    <td className="texto">{caja.anioDocumentos ?? "—"}</td>
                    <td className="texto">{caja.clasificacion ?? "—"}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        ) : (
          <div className="hint" style={{ marginBottom: 22 }}>No se terminaron cajas esta semana.</div>
        )}

        <div className="reporte-totales">
          <div className="t">
            <span className="k">Total carpetas</span>
            <span className="v num">{resumen.totalCarpetas}</span>
          </div>
          <div className="t">
            <span className="k">Total cajas</span>
            <span className="v num">{resumen.totalCajas}</span>
          </div>
          {esSemanaActual && cajaActiva && (
            <div className="t">
              <span className="k">En curso (no contabilizada)</span>
              <span className="v num">Caja {cajaActiva.numero} · {cajaActiva.carpetas}</span>
            </div>
          )}
        </div>

        <div className="reporte-pie">
          <div>Generado el {formatoLargo(hoyStr())}</div>
          <div className="firma">
            <div className="linea" />
            {usuario.nombre}
          </div>
        </div>
      </div>
    </div>
  );
}
