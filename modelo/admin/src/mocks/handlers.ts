import { HttpResponse, http } from "msw"
import { hasMockSession, mockProfile } from "./auth-client"
import { identityUsersHandlers, mockUser } from "./identity-users"
import { apiUrl, problem, unauthorized } from "./problem"

/* Como a API: só o administrador da plataforma passa; as outras contas recebem a recusa de conta sem acesso (RN-AUT-01). */
const notActiveAccount = () =>
  problem(401, {
    title: "Conta sem acesso.",
    code: "Identity.LocalAccountNotActive",
    detail: "A conta não tem acesso ativo.",
  })

export const handlers = [
  http.get(apiUrl("identity/users/me"), () => {
    if (!hasMockSession()) return unauthorized()
    if (mockProfile() !== "administrator") return notActiveAccount()
    return HttpResponse.json(mockUser)
  }),
  ...identityUsersHandlers,
]
