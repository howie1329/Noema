import { defineConfig } from "vite"

// Only the short-lived asset worker can connect to model hosts.
const policy =
  "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; connect-src "
export default defineConfig({
  root: import.meta.dirname,
  publicDir: false,
  worker: { format: "es" },
  plugins: [
    {
      name: "private-chat-headers",
      configurePreviewServer(server) {
        server.middlewares.use((req, res, next) => {
          const download = /^\/assets\/download\.worker-[\w-]+\.js$/.test(
            req.url ?? "",
          )
          res.setHeader(
            "Content-Security-Policy",
            policy +
              (download
                ? "https://huggingface.co https://*.huggingface.co https://*.hf.co https://raw.githubusercontent.com"
                : "'none'"),
          )
          res.setHeader("Cache-Control", "no-store")
          res.setHeader("Referrer-Policy", "no-referrer")
          next()
        })
      },
    },
  ],
  preview: { host: "127.0.0.1", port: 4173 },
})
