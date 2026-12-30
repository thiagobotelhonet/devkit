import { QueryClientProvider } from "@tanstack/react-query"
import { createRouter } from "@tanstack/react-router"
import { getGlobalStartContext } from "@tanstack/react-start"
import { routeTree } from "./routeTree.gen"
import { createQueryClient } from "./shared/api/query-client"
import { ThemeProvider } from "./shared/components/theme-provider"

/* O TanStack Start chama isto uma vez por carga de página, no servidor e no navegador. */
export function getRouter() {
  const queryClient = createQueryClient()
  // O código desta visita (src/server.ts), que o framework escreve em cada script da página. No navegador não há.
  const nonce = getGlobalStartContext()?.nonce
  return createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
    scrollRestoration: true,
    ssr: { nonce },
    // biome-ignore lint/correctness/noComponentHookFactories: o Wrap usa o queryClient desta carga e nasce uma vez por router.
    Wrap: ({ children }) => (
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      </ThemeProvider>
    ),
  })
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
  interface StaticDataRouteOption {
    /* O título da tela, no topo e na aba do navegador. */
    title?: string
    /* O último passo do caminho, numa tela dentro de um item do menu: "Novo", "Editar". */
    crumb?: string
  }
}
