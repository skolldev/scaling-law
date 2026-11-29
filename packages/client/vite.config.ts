import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "../..");

export default defineConfig({
  // Relative asset paths so the same build works on a static host under any
  // sub-path and inside the desktop shell's app:// protocol.
  base: "./",
  plugins: [react()],
  server: {
    port: 5180,
    strictPort: true,
    // Content files are read from data/ at the repo root.
    fs: { allow: [repoRoot] },
  },
  worker: { format: "es" },
  build: {
    target: "es2022",
    sourcemap: true,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: {
        main: resolve(here, "index.html"),
        prototype: resolve(here, "prototype.html"),
        determinism: resolve(here, "determinism.html"),
      },
    },
  },
});
