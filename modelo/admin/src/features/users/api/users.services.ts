import { requestJson } from "@/shared/api/client"
import {
  type LinkUserInput,
  linkedUserSchema,
  type UserAccessChange,
  type UsersSearch,
  userAccessSchema,
  usersPageSchema,
} from "../types/users.schemas"

/* O endereço fala português, a API fala inglês (IDI-04). */
export function fetchUsers(
  { pagina, porPagina }: UsersSearch,
  signal?: AbortSignal
) {
  return requestJson(usersPageSchema, "identity/users", {
    searchParams: { page: pagina, pageSize: porPagina },
    signal,
  })
}

export function linkUser(input: LinkUserInput) {
  return requestJson(linkedUserSchema, "identity/users", {
    method: "post",
    json: input,
  })
}

export function updateUserAccess(userId: string, change: UserAccessChange) {
  return requestJson(
    userAccessSchema,
    `identity/users/${encodeURIComponent(userId)}/access`,
    { method: "put", json: change }
  )
}
