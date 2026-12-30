import { createFileRoute } from "@tanstack/react-router"
import { useLeaveOnSignOutElsewhere } from "@/features/auth/api/auth.mutations"
import { sessionQueryOptions } from "@/features/auth/api/auth.queries"
import { leaveToSignIn } from "@/features/auth/api/auth.services"
import { SignOutFailed } from "@/features/auth/components/sign-out-failed"

/*
 * "Não foi possível sair": a sessão continua, e outra aba que sair leva esta à página de entrada. Sem sessão, o
 * endereço vai à página de entrada, como qualquer outro do Devkit Produto, pedindo a senha, porque quem chegou aqui tentou
 * sair (RN-AUT-02, RN-AUT-25). Sem conseguir ler a sessão (o Keycloak ou a API fora do ar), a página continua: é ela
 * que oferece "Tentar de novo" (RN-AUT-29).
 */
export const Route = createFileRoute("/saida")({
  beforeLoad: async ({ context }) => {
    const session = await context.queryClient
      .fetchQuery(sessionQueryOptions())
      .catch(() => undefined)
    if (session?.status === "signed-out")
      return leaveToSignIn({ returnTo: "/", prompt: "login" })
  },
  component: SignOutFailedPage,
})

function SignOutFailedPage() {
  useLeaveOnSignOutElsewhere()
  return (
    <main className="flex min-h-screen bg-canvas px-5 py-12">
      <SignOutFailed />
    </main>
  )
}
