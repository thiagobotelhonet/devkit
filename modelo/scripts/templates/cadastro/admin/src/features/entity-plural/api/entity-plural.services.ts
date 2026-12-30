import { api, requestJson } from "@/shared/api/client"
import {
  type EntityNameInput,
  type EntityPluralSearch,
  entityNameSchema,
  entityPluralPageSchema,
} from "../types/entity-plural.schemas"

const path = "{{caminhoDaApi}}"
const itemPath = (id: string) => `${path}/${encodeURIComponent(id)}`

/* O endereço fala português, a API fala inglês (IDI-04). */
export function fetchEntityPlural(
  { q, situacao, ordenarPor, ordem, pagina, porPagina }: EntityPluralSearch,
  signal?: AbortSignal
) {
  const searchParams = new URLSearchParams({
    page: `${pagina}`,
    pageSize: `${porPagina}`,
  })
  if (q.trim()) searchParams.set("search", q.trim())
  if (situacao) searchParams.set("isActive", `${situacao === "ativ{{o}}s"}`)
  if (ordenarPor) {
    searchParams.set("sortBy", ordenarPor)
    searchParams.set("direction", ordem === "desc" ? "Desc" : "Asc")
  }
  return requestJson(entityPluralPageSchema, path, { searchParams, signal })
}

export function fetchEntityName(id: string, signal?: AbortSignal) {
  return requestJson(entityNameSchema, itemPath(id), { signal })
}

export function createEntityName(input: EntityNameInput) {
  return requestJson(entityNameSchema, path, { method: "post", json: input })
}

export function updateEntityName(
  id: string,
  input: EntityNameInput & { version: number }
) {
  return requestJson(entityNameSchema, itemPath(id), {
    method: "put",
    json: input,
  })
}

export async function deleteEntityName(id: string) {
  await api(itemPath(id), { method: "delete" })
}
