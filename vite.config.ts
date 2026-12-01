import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";

export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: [react(), tailwind(), ...(mode === "demo" ? [viteSingleFile()] : [])],
  build: mode === "demo" ? { outDir: "demo-build", assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 10_000 } : { chunkSizeWarningLimit: 4000 },
}));
