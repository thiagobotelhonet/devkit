// Regrava o src/routeTree.gen.ts a partir das rotas que existem, sem deixar servidor no ar: o plugin do TanStack Start
// faz isso ao subir o Vite, e aqui o Vite sobe e desce. Uso: pnpm routes.
import { createServer } from "vite"

const server = await createServer({
  mode: "routes",
  logLevel: "error",
  server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
await server.close()
