import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import type { EntityName, EntityNameInput } from "../types/entity-plural.schemas"
import { entityPluralKeys } from "./entity-plural.queries"
import {
  createEntityName,
  deleteEntityName,
  updateEntityName,
} from "./entity-plural.services"

/*
 * O aviso e o cache ficam aqui, e não na tela: valem mesmo para quem saiu dela com a gravação no meio (API-14). A
 * gravação que falhou pode ter acontecido, então a lista é buscada de novo nos dois casos.
 */
function useEntityPluralCache() {
  const queryClient = useQueryClient()
  const refreshLists = () =>
    void queryClient.invalidateQueries({ queryKey: entityPluralKeys.lists() })
  return {
    refreshLists,
    keep: (item: EntityName) => {
      queryClient.setQueryData(entityPluralKeys.detail(item.id), item)
      refreshLists()
    },
    drop: (id: string) => {
      queryClient.removeQueries({ queryKey: entityPluralKeys.detail(id) })
      refreshLists()
    },
  }
}

export function useCreateEntityName() {
  const cache = useEntityPluralCache()
  return useMutation({
    mutationFn: createEntityName,
    onSuccess: (item) => {
      toast.success("{{Singular}} criad{{o}}.")
      cache.keep(item)
    },
    onError: cache.refreshLists,
  })
}

export function useUpdateEntityName({ id, version }: EntityName) {
  const cache = useEntityPluralCache()
  return useMutation({
    mutationFn: (input: EntityNameInput) =>
      updateEntityName(id, { ...input, version }),
    onSuccess: (item) => {
      toast.success("{{Singular}} salv{{o}}.")
      cache.keep(item)
    },
    onError: cache.refreshLists,
  })
}

export function useDeleteEntityName() {
  const cache = useEntityPluralCache()
  return useMutation({
    mutationFn: (item: EntityName) => deleteEntityName(item.id),
    onSuccess: (_, item) => {
      toast.success("{{Singular}} excluíd{{o}}.")
      cache.drop(item.id)
    },
    onError: cache.refreshLists,
  })
}
