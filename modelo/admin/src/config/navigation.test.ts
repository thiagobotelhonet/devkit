import { BoxIcon, UsersIcon } from "lucide-react"
import { describe, expect, it } from "vitest"
import {
  firstNavigationTarget,
  type NavigationGroup,
  navigation,
  navigationTrail,
  visibleNavigation,
} from "./navigation"

/* As rotas do teste não existem na árvore do app. */
const groups = [
  {
    title: "Estoque",
    items: [
      {
        title: "Produtos",
        icon: BoxIcon,
        items: [
          { title: "Catálogo", to: "/produtos", requiredRole: "Manager" },
          { title: "Marcas", to: "/produtos/marcas" },
        ],
      },
    ],
  },
  {
    title: "Administração",
    items: [
      {
        title: "Usuários",
        to: "/usuarios",
        icon: UsersIcon,
        requiredRole: "Administrator",
      },
    ],
  },
] as unknown as NavigationGroup[]

describe("menu por perfil", () => {
  it("tira a tela, o submenu e o grupo que a pessoa não vê", () => {
    expect(visibleNavigation([], groups).map((group) => group.title)).toEqual([
      "Estoque",
    ])
    expect(visibleNavigation([], groups)[0].items[0]).toMatchObject({
      items: [{ title: "Marcas" }],
    })
    const withoutOpenLinks = [
      {
        ...groups[0],
        items: [{ ...groups[0].items[0], requiredRole: "Manager" }],
      },
    ] as NavigationGroup[]
    expect(visibleNavigation([], withoutOpenLinks)).toEqual([])
  })

  it("RN-AUT-20 a primeira tela é a primeira que a pessoa vê, inclusive dentro de submenu", () => {
    expect(firstNavigationTarget(["Manager"], groups)).toBe("/produtos")
    expect(firstNavigationTarget(["Administrator"], groups)).toBe(
      "/produtos/marcas"
    )
    expect(firstNavigationTarget(["Administrator"], groups.slice(1))).toBe(
      "/usuarios"
    )
    expect(firstNavigationTarget([], groups.slice(1))).toBeUndefined()
  })

  it("o administrador sempre tem uma primeira tela", () => {
    expect(firstNavigationTarget(["Administrator"], navigation)).toBeDefined()
  })
})

describe("caminho da página", () => {
  it("vai do grupo ao item, passando pelo submenu", () => {
    expect(navigationTrail("/produtos", groups)).toMatchObject({
      above: ["Estoque", "Produtos"],
      link: { title: "Catálogo" },
    })
    expect(navigationTrail("/usuarios", groups)).toMatchObject({
      above: ["Administração"],
      link: { title: "Usuários" },
    })
  })

  it("vale para as telas de dentro, e o endereço mais longo ganha", () => {
    expect(navigationTrail("/produtos/42/editar", groups)?.link.title).toBe(
      "Catálogo"
    )
    expect(navigationTrail("/produtos/marcas/nova", groups)?.link.title).toBe(
      "Marcas"
    )
  })

  it("endereço parecido não conta, e fora do menu não há caminho", () => {
    expect(navigationTrail("/usuarios-antigos", groups)).toBeUndefined()
    expect(navigationTrail("/sem-acesso", groups)).toBeUndefined()
  })
})
