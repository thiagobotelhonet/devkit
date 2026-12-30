import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { AppLeaveGuard } from "./app-leave-guard"

function renderPage(hasChanges: boolean) {
  const rootRoute = createRootRoute({ component: () => <Outlet /> })
  const formRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    component: () => (
      <>
        <AppLeaveGuard when={hasChanges} />
        <p>Formulário</p>
        <Link to="/usuarios">Ir para a lista</Link>
      </>
    ),
  })
  const listRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/usuarios",
    component: () => <p>Lista</p>,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([formRoute, listRoute]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  })

  render(<RouterProvider router={router} />)
}

describe("AppLeaveGuard", () => {
  it("sai direto quando não há alteração", async () => {
    const user = userEvent.setup()
    renderPage(false)

    await user.click(await screen.findByText("Ir para a lista"))

    expect(await screen.findByText("Lista")).toBeInTheDocument()
    expect(screen.queryByRole("alertdialog")).toBeNull()
  })

  it("pergunta antes de sair com alteração, e fica ao continuar editando", async () => {
    const user = userEvent.setup()
    renderPage(true)

    await user.click(await screen.findByText("Ir para a lista"))

    expect(
      await screen.findByRole("alertdialog", {
        name: "Descartar as alterações?",
      })
    ).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Continuar editando" }))

    expect(screen.getByText("Formulário")).toBeInTheDocument()
    expect(screen.queryByText("Lista")).toBeNull()
  })

  it("sai ao descartar as alterações", async () => {
    const user = userEvent.setup()
    renderPage(true)

    await user.click(await screen.findByText("Ir para a lista"))
    await user.click(await screen.findByRole("button", { name: "Descartar" }))

    expect(await screen.findByText("Lista")).toBeInTheDocument()
  })
})
