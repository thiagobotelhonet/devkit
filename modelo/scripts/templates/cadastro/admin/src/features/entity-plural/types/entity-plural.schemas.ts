import { z } from "zod"
import { pageParam, pageSizeParam } from "@/shared/lib/page-size"
import { isStorable, unstorableMessage } from "@/shared/lib/storable-text"

/* O que fica no endereço da lista, em português (IDI-04). */
export const entityPluralSearchSchema = z.object({
  q: z.string().max(200).default("").catch(""),
  situacao: z
    .enum(["ativ{{o}}s", "inativ{{o}}s"])
    .optional()
    .catch(undefined),
  ordenarPor: z.enum(["name", "createdAt"]).optional().catch(undefined),
  ordem: z.enum(["asc", "desc"]).optional().catch(undefined),
  pagina: pageParam(),
  porPagina: pageSizeParam(),
})
export type EntityPluralSearch = z.infer<typeof entityPluralSearchSchema>
export const defaultEntityPluralSearch: EntityPluralSearch =
  entityPluralSearchSchema.parse({})

export const entityNameSchema = z.object({
  id: z.guid(),
  name: z.string(),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string().nullable(),
  /* A versão lida volta na gravação, para uma pessoa não gravar por cima da outra. */
  version: z.number().int(),
})
export type EntityName = z.infer<typeof entityNameSchema>

export const entityPluralPageSchema = z.object({
  items: z.array(entityNameSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
  totalPages: z.number().int(),
})
export type EntityPluralPage = z.infer<typeof entityPluralPageSchema>

/* Os mesmos limites que a API confere. */
export const entityNameInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Informe o nome.")
    .max(200, "Use no máximo 200 caracteres.")
    .refine(isStorable, unstorableMessage),
  isActive: z.boolean(),
})
export type EntityNameInput = z.infer<typeof entityNameInputSchema>

/* Os motivos de recusa que a tela trata de um jeito próprio. */
export const entityNameChangedCode = "ModuleName.EntityNameChanged"
