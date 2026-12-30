import { QueryClientProvider } from "@tanstack/react-query"
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router"
import { render } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { routeTree } from "@/routeTree.gen"
import { ThemeProvider } from "@/shared/components/theme-provider"
import { TooltipProvider } from "@/shared/components/ui/tooltip"
import { createTestQueryClient } from "./test-query-client"

/* Abre um endereço do app pela árvore de rotas real (TST-09): a casca, o
   loader da rota e a página, como no navegador. A sessão vem da simulação
   (`signInMockUser`, de `@/mocks/auth-client`) e as chamadas da página vão ao
   MSW do teste (TST-06). O cliente de consultas é o do app, sem nova
   tentativa. */
export function renderAppRoute(path: string) {
  const queryClient = createTestQueryClient()
  const router = createRouter({
    routeTree,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  render(
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  )
  return { router, queryClient, user: userEvent.setup() }
}
