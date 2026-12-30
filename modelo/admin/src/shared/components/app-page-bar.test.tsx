import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
  useNavigate,
} from "@tanstack/react-router"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { PencilIcon } from "lucide-react"
import { expect, it } from "vitest"
import { AppPageBar } from "@/shared/components/app-page-bar"
import { AppRowLink } from "@/shared/components/app-row-action"
import { TooltipProvider } from "@/shared/components/ui/tooltip"
import { useGoBack } from "@/shared/hooks/use-go-back"

function renderPages(path: string) {
  const rootRoute = createRootRoute()
  const list = createRoute({
    getParentRoute: () => rootRoute,
    path: "/pedidos",
    component: () => (
      <TooltipProvider>
        {/* A rota é da árvore do teste, que o tipo das rotas do app não conhece. */}
        <AppRowLink
          label="Editar"
          itemName="Pedido 42"
          icon={PencilIcon}
          to={"/pedidos/$id" as string}
          params={{ id: "42" } as never}
        />
      </TooltipProvider>
    ),
  })
  const order = createRoute({
    getParentRoute: () => rootRoute,
    path: "/pedidos/$id",
    component: function Order() {
      const navigate = useNavigate()
      const goBack = useGoBack(
        () => void navigate({ to: "/pedidos" as string })
      )
      return <AppPageBar onBack={goBack}>Ações</AppPageBar>
    },
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([list, order]),
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  render(<RouterProvider router={router} />)
  return { router, user: userEvent.setup() }
}

it("a ação da linha é link, e Voltar devolve a lista com os filtros", async () => {
  const { router, user } = renderPages("/pedidos?pagina=3")

  const edit = await screen.findByRole("link", { name: "Editar: Pedido 42" })
  expect(edit).toHaveAttribute("href", "/pedidos/42")
  await user.click(edit)
  await user.click(await screen.findByRole("button", { name: "Voltar" }))

  await waitFor(() =>
    expect(router.state.location.href).toBe("/pedidos?pagina=3")
  )
})

it("quem abriu o endereço direto vai para o destino combinado", async () => {
  const { router, user } = renderPages("/pedidos/42")

  await user.click(await screen.findByRole("button", { name: "Voltar" }))

  await waitFor(() => expect(router.state.location.href).toBe("/pedidos"))
})
