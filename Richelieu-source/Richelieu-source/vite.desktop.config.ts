import path from "node:path";
import { defineConfig } from "vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/** Exécutable hors ligne : le jeu seul, sans le serveur de l'aperçu. */
export default defineConfig({
  plugins: [viteReact(), tailwindcss()],
  resolve: {
    alias: [
      { find: "@/game/fleet-store", replacement: path.resolve("src/game/fleet-desktop.ts") },
      { find: "@", replacement: path.resolve("src") },
    ],
  },
  base: "/",
  build: {
    outDir: "desktop-dist",
    emptyOutDir: true,
    rollupOptions: {
      input: path.resolve("desktop/index.html"),
    },
  },
});
