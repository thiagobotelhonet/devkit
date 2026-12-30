import { keepPreviousData, queryOptions } from "@tanstack/react-query"
import type { EntityPluralSearch } from "../types/entity-plural.schemas"
import { fetchEntityName, fetchEntityPlural } from "./entity-plural.services"

export const entityPluralKeys = {
  all: ["entity-plural"] as const,
  lists: () => [...entityPluralKeys.all, "list"] as const,
  list: (search: EntityPluralSearch) =>
    [...entityPluralKeys.lists(), search] as const,
  details: () => [...entityPluralKeys.all, "detail"] as const,
  detail: (id: string) => [...entityPluralKeys.details(), id] as const,
}

export const entityPluralQueryOptions = (search: EntityPluralSearch) =>
  queryOptions({
    queryKey: entityPluralKeys.list(search),
    queryFn: ({ signal }) => fetchEntityPlural(search, signal),
    placeholderData: keepPreviousData,
  })

/* Id vazio é o que o endereço trouxe fora do formato: nem pergunta à API. */
export const entityNameQueryOptions = (id: string) =>
  queryOptions({
    queryKey: entityPluralKeys.detail(id),
    queryFn: ({ signal }) => fetchEntityName(id, signal),
    enabled: id !== "",
  })
