import { z } from "zod"

export const userSchema = z.object({
  id: z.guid(),
  userName: z.string(),
  userEmail: z.string(),
  roles: z.array(z.string()),
})
export type User = z.infer<typeof userSchema>

/* Só orienta a tela; a API autoriza cada chamada (SEG-03). */
export function isAdministrator(roles: string[]) {
  return roles.includes("Administrator")
}

const roleLabels: Record<string, string> = {
  Administrator: "Administrador",
  User: "Usuário",
}

export function roleLabel(roles: string[]) {
  const labels = roles.flatMap((role) => roleLabels[role] ?? [])
  return labels.length > 0 ? labels.join(", ") : undefined
}

export type Session =
  | { status: "signed-in"; user: User }
  | { status: "signed-out" }
  | { status: "no-access" }

/* O `/login` só redireciona; o `manual` dos endereços antigos é ignorado. */
export const loginSearchSchema = z.object({
  voltarPara: z.string().default("/").catch("/"),
})
export type LoginSearch = z.infer<typeof loginSearchSchema>
export const defaultLoginSearch: LoginSearch = { voltarPara: "/" }
