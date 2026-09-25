import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
// Las fuentes van dentro de la app en vez de pedirlas a Google Fonts: asi
// la descarga del informe las puede leer e incrustar en el PNG (con la hoja
// de estilos de otro dominio, el navegador no deja leerlas y la imagen salia
// con una fuente de reserva).
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/ibm-plex-sans/latin-700.css";
import "./styles/global.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
