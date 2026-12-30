import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { HTTPError } from "ky"
import { expect, it, vi } from "vitest"
import { ErrorPage, NotFoundPage } from "@/shared/components/error-page"

function renderApp(path: string, loader = vi.fn()) {
  const rootRoute = createRootRoute({
    component: Outlet,
    errorComponent: ErrorPage,
    notFoundComponent: NotFoundPage,
  })
  const home = createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    component: () => <p>Início</p>,
  })
  const report = createRoute({
    getParentRoute: () => rootRoute,
    path: "/relatorio",
    loader,
    component: () => <p>Relatório pronto</p>,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([home, report]),
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  render(<RouterProvider router={router} />)
  return router
}

it("a página de erro tenta de novo sem recarregar", async () => {
  const loader = vi
    .fn()
    .mockRejectedValueOnce(new Error("boom"))
    .mockResolvedValue(null)
  renderApp("/relatorio", loader)

  expect(
    await screen.findByRole("heading", {
      name: "Não foi possível abrir esta página",
    })
  ).toBeVisible()
  expect(screen.getByRole("alert")).not.toHaveTextContent("boom")

  await userEvent.click(
    screen.getByRole("button", { name: "Tentar novamente" })
  )

  expect(await screen.findByText("Relatório pronto")).toBeVisible()
})

it("a página de erro leva ao início", async () => {
  const router = renderApp(
    "/relatorio",
    vi.fn().mockRejectedValue(new Error("boom"))
  )

  await userEvent.click(
    await screen.findByRole("link", { name: "Ir para o início" })
  )

  expect(await screen.findByText("Início")).toBeVisible()
  expect(router.state.location.pathname).toBe("/")
})

it("endereço inexistente mostra página não encontrada com volta ao início", async () => {
  renderApp("/nao-existe")

  expect(
    await screen.findByRole("heading", { name: "Página não encontrada" })
  ).toBeVisible()
  expect(
    screen.getByRole("link", { name: "Ir para o início" })
  ).toHaveAttribute("href", "/")
})

it("na falha do servidor, a página pede para tentar de novo, sem culpar a conexão", async () => {
  const request = new Request("http://app.test/api/v1/identity/users")
  renderApp(
    "/relatorio",
    vi
      .fn()
      .mockRejectedValue(
        new HTTPError(new Response(null, { status: 502 }), request, {} as never)
      )
  )

  const alert = await screen.findByRole("alert")
  expect(alert).toHaveTextContent(
    "Tente de novo em instantes. Se continuar, fale com o suporte."
  )
  expect(alert).not.toHaveTextContent("Verifique sua conexão")
})

it("sem rede, a página fala da conexão", async () => {
  renderApp(
    "/relatorio",
    vi.fn().mockRejectedValue(new TypeError("Failed to fetch"))
  )

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Não foi possível conectar ao servidor. Verifique sua conexão."
  )
})
