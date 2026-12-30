import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import tailwindcss from "@tailwindcss/vite"
import { tanstackStart } from "@tanstack/react-start/plugin/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin } from "vite"
import { localPorts } from "./local-ports.ts"

const projectRequire = createRequire(import.meta.url)

function mockServiceWorker(): Plugin {
  return {
    name: "mock-service-worker",
    apply: (_, { command, mode }) => command === "serve" && mode === "mock",
    configureServer(server) {
      server.middlewares.use("/mockServiceWorker.js", (_, response) => {
        response.setHeader("Content-Type", "text/javascript")
        response.end(
          readFileSync(projectRequire.resolve("msw/mockServiceWorker.js"))
        )
      })
    },
  }
}

export default defineConfig(async ({ command }) => {
  // As portas do servidor de desenvolvimento e do preview são as do ambiente
  // local (local-ports.ts), fixas: o realm só aceita a volta do login na porta
  // do front. O build não lê porta: a imagem do front é construída só com
  // `admin/`, sem o bloco de portas.
  const ports = command === "serve" ? await localPorts() : undefined
  return {
    resolve: { tsconfigPaths: true },
    plugins: [
      tailwindcss(),
      // O navegador monta a página (src/start.ts), e o mesmo servidor responde
      // as rotas do BFF (`/auth/*` e `/api/*`) (DB-WEB-02). Sem a página pronta
      // do modo SPA: cada visita leva o próprio código de script (src/server.ts).
      tanstackStart({
        router: { quoteStyle: "double", semicolons: false },
      }),
      react(),
      mockServiceWorker(),
    ],
    server: ports && { port: ports.FRONT_PORT, strictPort: true },
    preview: ports && { port: ports.FRONT_PREVIEW_PORT, strictPort: true },
  }
})
