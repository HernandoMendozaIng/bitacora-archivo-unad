import { useEffect, useRef, useState } from "react";
import { unirSinRepetir } from "@bitacora/core";

// Lo minimo de la Web Speech API que uso (TypeScript no la trae completa).
interface Reconocimiento {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
}
type ConstructorReconocimiento = new () => Reconocimiento;

function constructor(): ConstructorReconocimiento | null {
  const w = window as unknown as { SpeechRecognition?: ConstructorReconocimiento; webkitSpeechRecognition?: ConstructorReconocimiento };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

// Dictado con el reconocimiento de voz del navegador (Chrome, Edge y
// Safari en iPhone). Donde no existe, queda el cuadro de texto: el
// micrófono del teclado del celular también sirve para dictar ahí.
export function useDictado(onTexto: (texto: string) => void) {
  const [escuchando, setEscuchando] = useState(false);
  const [error, setError] = useState("");
  const rec = useRef<Reconocimiento | null>(null);
  const alEmpezar = useRef("");
  const onTextoRef = useRef(onTexto);
  onTextoRef.current = onTexto;
  const disponible = typeof window !== "undefined" && constructor() !== null;

  useEffect(() => () => rec.current?.stop(), []);

  function empezar(textoPrevio: string) {
    const Rec = constructor();
    if (!Rec) return;
    setError("");
    const r = new Rec();
    r.lang = "es-CO";
    r.continuous = true;
    r.interimResults = true;
    alEmpezar.current = textoPrevio ? `${textoPrevio.trim()} ` : "";
    // Reconstruyo el texto desde todos los resultados en cada evento, en
    // vez de ir sumando: Chrome en Android (y a veces Safari) repite en
    // cada resultado todo lo dicho antes, y sumarlos duplicaba la cedula y
    // corria el nombre.
    r.onresult = (e) => {
      const trozos = Array.from({ length: e.results.length }, (_, i) => e.results[i][0].transcript);
      onTextoRef.current((alEmpezar.current + unirSinRepetir(trozos)).replace(/\s+/g, " "));
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        setError("El navegador no dio permiso para usar el micrófono.");
      } else if (e.error !== "no-speech" && e.error !== "aborted") {
        setError("Se cortó el dictado. Toca el micrófono para seguir.");
      }
    };
    r.onend = () => setEscuchando(false);
    rec.current = r;
    r.start();
    setEscuchando(true);
  }

  function detener() {
    rec.current?.stop();
  }

  return { disponible, escuchando, error, empezar, detener };
}

