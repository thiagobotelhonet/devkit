import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router"
import { render, screen } from "@testing-library/react"
import { expect, it } from "vitest"
import { SiteHeader } from "@/shared/components/site-header"
import { SidebarProvider } from "@/shared/components/ui/sidebar"

function renderHeader(path: string) {
  const rootRoute = createRootRoute({
    component: () => (
      <SidebarProvider>
        <SiteHeader />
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
    staticData: { title: "Pedido" },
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
