import { useEffect, useMemo, useRef, useState } from "react";
import type { Caja, Meta, MonitorPublico, Usuario } from "@bitacora/core";
import { aMonitorPublico, gruposVinculados } from "@bitacora/core";
import { escucharEquipo, escucharFirma, guardarFirma, publicarMonitor } from "./repo";
import { prepararFirma, tieneFirma } from "./firma";

// Mantiene mi resumen publicado en el directorio del equipo y me devuelve
// con quien quedo vinculado. Solo publico cuando ya llegaron mis cajas y
// metas: publicar antes borraria mi avance del directorio por un instante.
export function useEquipo(usuario: Usuario, cajas: Caja[], metas: Meta[], datosListos: boolean) {
  const [directorio, setDirectorio] = useState<MonitorPublico[]>([]);
  // Solo miro MI firma (si existe o no): las de los demas las carga el
  // informe cuando las necesita.
  const [miFirma, setMiFirma] = useState<string | null | undefined>(undefined);
  const publicado = useRef("");
  const idPublico = usuario.idPublico;

  useEffect(() => escucharEquipo(setDirectorio), []);
  useEffect(() => (idPublico ? escucharFirma(idPublico, setMiFirma) : undefined), [idPublico]);

  // La firma que venia fija en la app (la de Hernando) pasa a su perfil la
  // primera vez que entra, para que desde ahi todas las firmas funcionen
  // igual: cada quien la cambia o la quita desde Perfil.
  const sembrada = useRef(false);
  useEffect(() => {
    if (!idPublico || miFirma !== null || sembrada.current) return;
    sembrada.current = true;
    tieneFirma(usuario.cedula)
      .then(async (es) => {
        if (!es) return;
        const png = await prepararFirma(await (await fetch("/firma.png")).blob());
        await guardarFirma(idPublico, png);
      })
      .catch(() => { sembrada.current = false; });
  }, [idPublico, miFirma, usuario.cedula]);

  const firma = Boolean(miFirma);
  const yo = useMemo(
    () => (idPublico ? aMonitorPublico({ ...usuario, idPublico }, firma, cajas, metas) : null),
    [usuario, idPublico, firma, cajas, metas],
  );

  // Espero un momento antes de publicar para juntar en una sola escritura
  // los cambios que llegan seguidos (cerrar una caja y abrir la siguiente).
  // Es una escritura al abrir la app y otra por cada cambio real.
  useEffect(() => {
    if (!yo || !datosListos) return;
    const texto = JSON.stringify(yo);
    if (texto === publicado.current) return;
    const espera = setTimeout(() => {
      publicarMonitor(yo)
        .then(() => { publicado.current = texto; })
        .catch(() => {});
    }, 800);
    return () => clearTimeout(espera);
  }, [yo, datosListos]);

  // Para vincularme uso mi version local (la mas fresca) en vez de la que
  // devuelve el directorio, que puede venir un segundo atrasada.
  const todos = useMemo(
    () => (yo ? [yo, ...directorio.filter((m) => m.id !== yo.id)] : directorio),
    [yo, directorio],
  );
  const grupos = useMemo(() => (yo ? gruposVinculados(yo, todos) : []), [yo, todos]);

  return { yo, todos, grupos, miFirma: miFirma ?? null };
}
