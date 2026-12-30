import {
  createFileRoute,
  redirect,
  stripSearchParams,
} from "@tanstack/react-router"
import { sessionQueryOptions } from "@/features/auth/api/auth.queries"
import {
  leaveToSignIn,
  sanitizeReturnTo,
} from "@/features/auth/api/auth.services"
import {
  defaultLoginSearch,
  loginSearchSchema,
} from "@/features/auth/types/auth.schemas"

/* Só redireciona: fica para os endereços antigos (favoritos, Keycloak com a volta antiga da saída). */
export const Route = createFileRoute("/login")({
  validateSearch: loginSearchSchema,
  search: { middlewares: [stripSearchParams(defaultLoginSearch)] },
  beforeLoad: async ({ context, search }) => {
    const session = await context.queryClient.fetchQuery(sessionQueryOptions())
    if (session.status === "signed-in")
      throw redirect({
        href: sanitizeReturnTo(search.voltarPara),
        replace: true,
      })
    if (session.status === "no-access")
      throw redirect({ to: "/sem-acesso", replace: true })
    return leaveToSignIn({ returnTo: search.voltarPara })
  },
})
