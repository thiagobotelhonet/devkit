import type { LinkProps } from "@tanstack/react-router"
import { type LucideIcon, UsersIcon } from "lucide-react"

export type NavigationItem = {
  title: string
  to: LinkProps["to"]
  icon: LucideIcon
  /* Aparece só para quem tem este perfil no /me; a API autoriza do mesmo jeito (SEG-03). */
  requiredRole?: string
}

/* A primeira entrada que a pessoa vê é o destino do endereço inicial (RN-AUT-20). */
export const navigation: NavigationItem[] = [
  {
    title: "Usuários",
    to: "/usuarios",
    icon: UsersIcon,
    requiredRole: "Administrator",
  },
]

/* O endereço da primeira entrada do menu que a pessoa vê, ou nenhum. */
export function firstNavigationTarget(roles: string[]) {
  return navigation.find(
    (item) => !item.requiredRole || roles.includes(item.requiredRole)
  )?.to
}
