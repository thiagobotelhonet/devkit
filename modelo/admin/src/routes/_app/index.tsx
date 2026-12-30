import { createFileRoute, redirect } from "@tanstack/react-router"
import { firstNavigationTarget } from "@/config/navigation"

/* O endereço inicial leva à primeira tela do menu, hoje Usuários (RN-AUT-20). */
export const Route = createFileRoute("/_app/")({
  beforeLoad: ({ context }) => {
    const target = firstNavigationTarget(context.user.roles)
    throw redirect({ to: target ?? "/sem-acesso", replace: true })
  },
})
