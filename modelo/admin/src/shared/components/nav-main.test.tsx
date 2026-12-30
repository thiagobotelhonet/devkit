import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, it, vi } from "vitest"
import { NavMain } from "@/shared/components/nav-main"
import {
  Sidebar,
  SidebarProvider,
  SidebarTrigger,
} from "@/shared/components/ui/sidebar"
import { TooltipProvider } from "@/shared/components/ui/tooltip"

function renderMenu(
  path: string,
  {
    open = true,
    roles = ["Administrator"],
  }: { open?: boolean; roles?: string[] } = {}
) {
  const rootRoute = createRootRoute({
    component: () => (
      <TooltipProvider>
        <SidebarProvider defaultOpen={open}>
          <Sidebar collapsible="icon">
            <NavMain roles={roles} />
          </Sidebar>
          <SidebarTrigger aria-label="Abrir ou fechar o menu" />
          <Outlet />
        </SidebarProvider>
      </TooltipProvider>
    ),
  })
  const page = (pagePath: string) =>
    createRoute({
      getParentRoute: () => rootRoute,
      path: pagePath,
      component: () => null,
    })
  const router = createRouter({
    routeTree: rootRoute.addChildren([
      page("/"),
      page("/outra"),
      page("/usuarios"),
    ]),
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  render(<RouterProvider router={router} />)
  return router
}

it("marca como ativo o item da página aberta", async () => {
  renderMenu("/usuarios")

  const item = await screen.findByRole("link", { name: "Usuários" })
  expect(item).toHaveAttribute("aria-current", "page")
  expect(item).toHaveAttribute("data-active")
})

it("com busca no endereço, o item ativo continua anunciado como página atual", async () => {
  renderMenu("/usuarios?pagina=2")

  const item = await screen.findByRole("link", { name: "Usuários" })
  expect(item).toHaveAttribute("aria-current", "page")
  expect(item).toHaveAttribute("data-active")
})

it("não marca Usuários como ativo em outra página", async () => {
  renderMenu("/outra")

  const item = await screen.findByRole("link", { name: "Usuários" })
  expect(item).not.toHaveAttribute("aria-current")
  expect(item).not.toHaveAttribute("data-active")
})

it("recolhido, o item mantém o nome e mostra o balão ao passar o mouse", async () => {
  const user = userEvent.setup()
  renderMenu("/usuarios", { open: false })

  const item = await screen.findByRole("link", { name: "Usuários" })
  await user.hover(item)

  const texts = await screen.findAllByText("Usuários")
  expect(texts).toHaveLength(2)
  await waitFor(() => expect(texts[1]).toBeVisible())
})

it("aberto, o item não mostra o balão", async () => {
  const user = userEvent.setup()
  renderMenu("/usuarios")

  await user.hover(await screen.findByRole("link", { name: "Usuários" }))

  for (const text of screen.getAllByText("Usuários").slice(1))
    expect(text).not.toBeVisible()
})

it("no celular, tocar num item navega e fecha o menu", async () => {
  vi.stubGlobal("innerWidth", 390)
  const user = userEvent.setup()
  const router = renderMenu("/outra")

  await user.click(
    await screen.findByRole("button", { name: "Abrir ou fechar o menu" })
  )
  const menu = await screen.findByRole("dialog", { name: "Menu" })
  await user.click(within(menu).getByRole("link", { name: "Usuários" }))

  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  )
  expect(router.state.location.pathname).toBe("/usuarios")
})

it("mostra Usuários só para quem tem o papel de administrador", async () => {
  renderMenu("/outra", { roles: ["Administrator"] })

  expect(await screen.findByRole("link", { name: "Usuários" })).toHaveAttribute(
    "href",
    "/usuarios"
  )
})

it("esconde Usuários de quem não é administrador", async () => {
  renderMenu("/outra", { roles: ["User"] })

  await screen.findByRole("button", { name: "Abrir ou fechar o menu" })
  expect(
    screen.queryByRole("link", { name: "Usuários" })
  ).not.toBeInTheDocument()
})

// RN-AUT-20: o menu não tem a Visão geral; Usuários é a primeira tela.
it("o menu não tem a Visão geral e começa por Usuários", async () => {
  renderMenu("/usuarios")

  const links = await screen.findAllByRole("link")
  expect(links[0]).toHaveAccessibleName("Usuários")
  expect(
    screen.queryByRole("link", { name: "Visão geral" })
  ).not.toBeInTheDocument()
})
