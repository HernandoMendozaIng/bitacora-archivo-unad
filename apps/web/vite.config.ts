import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // Firebase y React van en archivos aparte: casi nunca cambian, asi
        // que el navegador los guarda y, al publicar una mejora, solo vuelve
        // a descargar el codigo de la app (unos pocos KB).
        manualChunks: {
          firebase: ["firebase/app", "firebase/auth", "firebase/firestore"],
          react: ["react", "react-dom"],
        },
      },
    },
    // Las librerias grandes (Excel, PDF) ya se cargan solo cuando se usan;
    // este aviso de tamaño no aplica a ellas.
    chunkSizeWarningLimit: 1000,
  },
});
