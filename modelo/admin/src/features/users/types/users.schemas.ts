import { z } from "zod"
import { pageParam, pageSizeParam } from "@/shared/lib/page-size"

export const usersSearchSchema = z.object({
  pagina: pageParam(),
  porPagina: pageSizeParam(),
})
export type UsersSearch = z.infer<typeof usersSearchSchema>
export const defaultUsersSearch: UsersSearch = usersSearchSchema.parse({})

export const userItemSchema = z.object({
  id: z.guid(),
  /* O ID do usuário no Keycloak (Users > Details > ID). */
  subject: z.string(),
  userName: z.string(),
  userEmail: z.string(),
  isActive: z.boolean(),
})
export type UserItem = z.infer<typeof userItemSchema>

export const usersPageSchema = z.object({
  items: z.array(userItemSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
  totalPages: z.number().int(),
})
export type UsersPage = z.infer<typeof usersPageSchema>

/* O EmailAddress() da API: um @, nem no começo nem no fim; o z.email() recusa endereços que ela aceita. */
const apiEmailPattern = /^[^@]+@[^@]+$/

/*
 * O que o TextCleaning.IsStorable da API recusa: caractere de controle (U+0000 a U+001F e U+007F a U+009F, tab e
 * quebra de linha inclusive), surrogate solto e os não caracteres U+FFFE e U+FFFF. Com a flag u, o par de surrogates
 * de um emoji é um caractere só e passa; o \p{Cs} pega só o solto.
 */
const unstorableCharacter = /[\p{Cc}\p{Cs}\uFFFE\uFFFF]/u
const isStorable = (text: string) => !unstorableCharacter.test(text)
const unstorableMessage =
  "Há caracteres que não podem ser gravados, como a tabulação."

/* Os mesmos limites que a API confere; as pontas são aparadas, porque a API as recusa. */
export const linkUserInputSchema = z.object({
  subject: z
    .string()
    .trim()
    .min(1, "Informe o ID do usuário no Keycloak.")
    .max(255, "Use no máximo 255 caracteres.")
    .refine(isStorable, unstorableMessage),
  userName: z
    .string()
    .trim()
    .min(1, "Informe o nome.")
    .max(200, "Use no máximo 200 caracteres.")
    .refine(isStorable, unstorableMessage),
  userEmail: z
    .string()
    .trim()
    .min(1, "Informe o e-mail.")
    .pipe(
      z
        .string()
        .regex(apiEmailPattern, "Informe um e-mail válido.")
        .max(254, "Use no máximo 254 caracteres.")
        .refine(isStorable, unstorableMessage)
    ),
})
export type LinkUserValues = z.input<typeof linkUserInputSchema>
export type LinkUserInput = z.output<typeof linkUserInputSchema>

export const linkedUserSchema = z.object({
  id: z.guid(),
  subject: z.string(),
})

export type UserAccessAction = "deactivate" | "reactivate" | "end-sessions"
export type UserAccessChange = { isActive: boolean; revokeTokens: boolean }

export const userAccessSchema = z.object({
  id: z.guid(),
  isActive: z.boolean(),
  tokensValidAfter: z.string(),
})
