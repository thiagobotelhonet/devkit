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
import { BoxIcon } from "lucide-react"
import { describe, expect, it, vi } from "vitest"
import {
  firstNavigationTarget,
  type NavigationGroup,
} from "@/config/navigation"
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
    groups,
  }: { open?: boolean; roles?: string[]; groups?: NavigationGroup[] } = {}
) {
  const rootRoute = createRootRoute({
    component: () => (
      <TooltipProvider>
        <SidebarProvider defaultOpen={open}>
          <Sidebar collapsible="icon">
            <NavMain roles={roles} groups={groups} />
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
      page("/produtos"),
      page("/marcas"),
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

// RN-AUT-20: o endereço inicial abre a primeira tela do menu, então ela é a primeira da lista.
it("RN-AUT-20 o menu começa pela tela do endereço inicial", async () => {
  renderMenu("/usuarios")

  const links = await screen.findAllByRole("link")
  expect(links[0]).toHaveAttribute(
    "href",
    firstNavigationTarget(["Administrator"])
  )
  expect(
    screen.queryByRole("link", { name: "Visão geral" })
  ).not.toBeInTheDocument()
})

it("cada grupo dá nome à lista dele", async () => {
  renderMenu("/usuarios")

  const list = await screen.findByRole("list", { name: "Administração" })
  expect(within(list).getByRole("link", { name: "Usuários" })).toBeVisible()
})

describe("submenu", () => {
  /* As rotas são as da árvore do teste, que o tipo das rotas do app não conhece. */
  const groups = [
    {
      title: "Cadastros",
      items: [
        {
          title: "Estoque",
          icon: BoxIcon,
          items: [
            { title: "Produtos", to: "/produtos" },
            { title: "Marcas", to: "/marcas" },
          ],
        },
      ],
    },
  ] as unknown as NavigationGroup[]

  it("nasce fechado e abre no clique e no teclado", async () => {
    const user = userEvent.setup()
    renderMenu("/outra", { groups })

    const trigger = await screen.findByRole("button", { name: "Estoque" })
    expect(trigger).toHaveAttribute("aria-expanded", "false")
    expect(
      screen.queryByRole("link", { name: "Produtos" })
    ).not.toBeInTheDocument()

    await user.click(trigger)
    expect(trigger).toHaveAttribute("aria-expanded", "true")
    expect(screen.getByRole("link", { name: "Produtos" })).toBeVisible()

    trigger.focus()
    await user.keyboard("{Enter}")
    expect(trigger).toHaveAttribute("aria-expanded", "false")
  })

  it("já vem aberto quando a página está nele, com o item marcado", async () => {
    renderMenu("/marcas", { groups })

    expect(
      await screen.findByRole("button", { name: "Estoque" })
    ).toHaveAttribute("aria-expanded", "true")
    expect(screen.getByRole("link", { name: "Marcas" })).toHaveAttribute(
      "aria-current",
      "page"
    )
    expect(screen.getByRole("link", { name: "Produtos" })).not.toHaveAttribute(
      "aria-current"
    )
  })

  it("abre quando a pessoa chega à tela por outro caminho, e ela pode fechar", async () => {
    const user = userEvent.setup()
    const router = renderMenu("/outra", { groups })
    const trigger = await screen.findByRole("button", { name: "Estoque" })

    await router.navigate({ to: "/produtos" as string })
    await waitFor(() =>
      expect(trigger).toHaveAttribute("aria-expanded", "true")
    )

    await user.click(trigger)
    expect(trigger).toHaveAttribute("aria-expanded", "false")
    expect(trigger).toHaveAttribute("data-active")
  })

  it("com a barra recolhida, vira um menu suspenso que leva à tela", async () => {
    const user = userEvent.setup()
    const router = renderMenu("/outra", { groups, open: false })

    await user.click(await screen.findByRole("button", { name: "Estoque" }))
    await user.click(await screen.findByRole("menuitem", { name: "Marcas" }))

    await waitFor(() => expect(router.state.location.pathname).toBe("/marcas"))
    await waitFor(() =>
      expect(screen.queryByRole("menu")).not.toBeInTheDocument()
    )
  })

  it("no celular, tocar num item de dentro navega e fecha a barra", async () => {
    vi.stubGlobal("innerWidth", 390)
    const user = userEvent.setup()
    const router = renderMenu("/outra", { groups })

    await user.click(
      await screen.findByRole("button", { name: "Abrir ou fechar o menu" })
    )
    const bar = await screen.findByRole("dialog", { name: "Menu" })
    await user.click(within(bar).getByRole("button", { name: "Estoque" }))
    await user.click(within(bar).getByRole("link", { name: "Produtos" }))

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    )
    expect(router.state.location.pathname).toBe("/produtos")
  })
})
