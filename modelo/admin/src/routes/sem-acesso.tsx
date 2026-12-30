import { createFileRoute, redirect } from "@tanstack/react-router"
import { firstNavigationTarget } from "@/config/navigation"
import { useLeaveOnSignOutElsewhere } from "@/features/auth/api/auth.mutations"
import { sessionQueryOptions } from "@/features/auth/api/auth.queries"
import { leaveToSignIn } from "@/features/auth/api/auth.services"
import { NoAccess } from "@/features/auth/components/no-access"

export const Route = createFileRoute("/sem-acesso")({
  beforeLoad: async ({ context }) => {
    const session = await context.queryClient.fetchQuery(sessionQueryOptions())
    /* Quem tem uma tela vai a ela; a conta sem nenhuma tela fica aqui, sem laço. */
    if (
      session.status === "signed-in" &&
      firstNavigationTarget(session.user.roles)
    )
      throw redirect({ to: "/", replace: true })
    if (session.status === "signed-out") return leaveToSignIn({ returnTo: "/" })
  },
  component: NoAccessPage,
})

function NoAccessPage() {
  useLeaveOnSignOutElsewhere()
  return (
    <main className="flex min-h-screen bg-canvas px-5 py-12">
      <NoAccess />
    </main>
  )
}
