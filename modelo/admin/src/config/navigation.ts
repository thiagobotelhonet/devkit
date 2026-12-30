import type { LinkProps } from "@tanstack/react-router"
import { type LucideIcon, UsersIcon } from "lucide-react"

export type NavigationLink = {
  title: string
  to: LinkProps["to"]
  icon: LucideIcon
  /* Aparece só para quem tem este perfil no /me; a API autoriza do mesmo jeito (SEG-03). */
  requiredRole?: string
}

/* Um item que abre e mostra outros. */
export type NavigationMenu = {
  title: string
  icon: LucideIcon
  requiredRole?: string
  items: Omit<NavigationLink, "icon">[]
}

export type NavigationGroup = {
  title: string
  items: (NavigationLink | NavigationMenu)[]
}

/* A primeira tela que a pessoa vê é o destino do endereço inicial (RN-AUT-20). */
export const navigation: NavigationGroup[] = [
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
]

const hasRole = (roles: string[], requiredRole?: string) =>
  !requiredRole || roles.includes(requiredRole)

/* O menu que a pessoa vê: submenu e grupo sem nenhuma tela dela somem. */
export function visibleNavigation(roles: string[], groups = navigation) {
  return groups
    .map((group) => ({
      ...group,
      items: group.items
        .filter((item) => hasRole(roles, item.requiredRole))
        .map((item) =>
          "items" in item
            ? {
                ...item,
                items: item.items.filter((link) =>
                  hasRole(roles, link.requiredRole)
                ),
              }
            : item
        )
        .filter((item) => !("items" in item) || item.items.length > 0),
    }))
    .filter((group) => group.items.length > 0)
}

/* O endereço da primeira tela do menu que a pessoa vê, ou nenhum. */
export function firstNavigationTarget(roles: string[], groups = navigation) {
  return visibleNavigation(roles, groups)
    .flatMap((group) => group.items)
    .flatMap((item) => ("items" in item ? item.items : [item]))[0]?.to
}

/* A tela aberta é esta ou está dentro dela: /pedidos/novo está em /pedidos. */
export function isInside(pathname: string, to: LinkProps["to"]) {
  return pathname === to || pathname.startsWith(`${to}/`)
}

/* O caminho até a tela aberta, do grupo ao item. Entre dois que servem, vale o endereço mais longo. */
export function navigationTrail(pathname: string, groups = navigation) {
  return groups
    .flatMap((group) =>
      group.items.flatMap((item) =>
        "items" in item
          ? item.items.map((link) => ({
              above: [group.title, item.title],
              link,
            }))
          : [{ above: [group.title], link: item }]
      )
    )
    .filter(({ link }) => isInside(pathname, link.to))
    .sort((a, b) => String(b.link.to).length - String(a.link.to).length)[0]
}
