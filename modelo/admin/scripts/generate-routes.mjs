// Regrava o src/routeTree.gen.ts a partir das rotas que existem, sem deixar servidor no ar: o plugin do TanStack Start
// faz isso ao subir o Vite, e aqui o Vite sobe e desce. Uso: pnpm routes.
import { createServer } from "vite"

const server = await createServer({
  mode: "routes",
  logLevel: "error",
  server: { middlewareMode: true, ws: false, watch: null },
  // Cache só daqui: no cache do painel, a lista de bibliotecas sem a busca faria o pnpm dev descobrir o resto durante o
  // uso e recarregar a página com o formulário preenchido.
  cacheDir: "node_modules/.vite-routes",
  optimizeDeps: { noDiscovery: true },
})
await server.close()
