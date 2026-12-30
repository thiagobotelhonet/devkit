import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router"
import { render, screen, within } from "@testing-library/react"
import { BoxIcon } from "lucide-react"
import { expect, it } from "vitest"
import type { NavigationGroup } from "@/config/navigation"
import { SiteHeader } from "@/shared/components/site-header"
import { SidebarProvider } from "@/shared/components/ui/sidebar"

/* As rotas são as da árvore do teste, que o tipo das rotas do app não conhece. */
const groups = [
  {
    title: "Vendas",
    items: [{ title: "Pedidos", to: "/pedidos", icon: BoxIcon }],
  },
] as unknown as NavigationGroup[]

function renderHeader(path: string) {
  const rootRoute = createRootRoute({
    component: () => (
      <SidebarProvider>
        <SiteHeader groups={groups} />
        <Outlet />
      </SidebarProvider>
    ),
  })
  const orders = createRoute({
    getParentRoute: () => rootRoute,
    path: "/pedidos",
    staticData: { title: "Pedidos" },
  })
  const order = createRoute({
    getParentRoute: () => orders,
    path: "$id",
    staticData: { title: "Pedido", crumb: "Detalhes" },
  })
  const untitled = createRoute({
    getParentRoute: () => rootRoute,
    path: "/sem-titulo",
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([orders.addChildren([order]), untitled]),
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  render(<RouterProvider router={router} />)
}

it("mostra como h1 o título declarado em staticData", async () => {
  renderHeader("/pedidos")

  expect(
    await screen.findByRole("heading", { level: 1, name: "Pedidos" })
  ).toBeVisible()
})

it("usa o título da rota mais funda que declara um", async () => {
  renderHeader("/pedidos/42")

  expect(
    await screen.findByRole("heading", { level: 1, name: "Pedido" })
  ).toBeVisible()
})

it("sem título declarado, mostra o nome da aplicação", async () => {
  renderHeader("/sem-titulo")

  expect(
    await screen.findByRole("heading", { level: 1, name: "Devkit Produto" })
  ).toBeVisible()
})

it("o gatilho do menu tem nome em português", async () => {
  renderHeader("/pedidos")

  expect(
    await screen.findByRole("button", { name: "Abrir ou fechar o menu" })
  ).toBeVisible()
})

it("na tela do menu, o caminho termina nela, sem link", async () => {
  renderHeader("/pedidos")

  const trail = within(
    await screen.findByRole("navigation", { name: "Caminho da página" })
  )
  expect(
    trail.getAllByRole("listitem").map((step) => step.textContent)
  ).toEqual(["Vendas", "Pedidos"])
  expect(trail.queryByRole("link")).not.toBeInTheDocument()
  expect(trail.getByText("Pedidos").closest("li")).toHaveAttribute(
    "aria-current",
    "page"
  )
})

it("numa tela de dentro, o item do menu vira link e o passo da rota fecha o caminho", async () => {
  renderHeader("/pedidos/42")

  const trail = within(
    await screen.findByRole("navigation", { name: "Caminho da página" })
  )
  expect(trail.getByRole("link", { name: "Pedidos" })).toHaveAttribute(
    "href",
    "/pedidos"
  )
  expect(trail.getByText("Detalhes")).toHaveAttribute("aria-current", "page")
})

it("fora do menu, não há caminho", async () => {
  renderHeader("/sem-titulo")

  await screen.findByRole("heading", { level: 1 })
  expect(
    screen.queryByRole("navigation", { name: "Caminho da página" })
  ).not.toBeInTheDocument()
})
