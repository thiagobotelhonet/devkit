import { HttpResponse, http } from "msw"
import { hasMockSession, mockProfile } from "./auth-client"
import {
  identityUsersHandlers,
  isAdministratorActive,
  mockUser,
  notActiveAccount,
} from "./identity-users"
import { apiUrl, unauthorized } from "./problem"

export const handlers = [
  http.get(apiUrl("identity/users/me"), () => {
    if (!hasMockSession()) return unauthorized()
    /* Só o administrador da plataforma passa (RN-AUT-01), e só com o vínculo ativo (RN-AUT-24). */
    if (mockProfile() !== "administrator" || !isAdministratorActive())
      return notActiveAccount()
    return HttpResponse.json(mockUser)
  }),
  ...identityUsersHandlers,
]
