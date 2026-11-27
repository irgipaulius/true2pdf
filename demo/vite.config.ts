import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const esri = {
  "/esri": {
    target: "https://server.arcgisonline.com",
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/esri/, "/ArcGIS/rest/services/World_Street_Map/MapServer/tile"),
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      input: {
        main: new URL("./index.html", import.meta.url).pathname,
        html2canvas: new URL("./html2canvas.html", import.meta.url).pathname,
      },
    },
  },
  server: { host: "127.0.0.1", port: 5173, strictPort: true, proxy: esri },
  preview: { host: "127.0.0.1", port: 4173, strictPort: true, proxy: esri },
});
