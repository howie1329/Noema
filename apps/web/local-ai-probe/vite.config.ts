import { defineConfig } from "vite"

// Separate production build. Never register this entry with Start or its public directory.
export default defineConfig({
  root: import.meta.dirname,
  publicDir: false,
  worker: { format: "es" },
  preview: {
    host: "127.0.0.1",
    headers: {
      "Cache-Control": "no-store",
      "Content-Security-Policy":
        "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'none'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    },
  },
})
