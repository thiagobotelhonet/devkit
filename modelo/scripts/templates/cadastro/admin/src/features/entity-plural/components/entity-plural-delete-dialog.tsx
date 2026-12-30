import { AppDeleteDialog } from "@/shared/components/app-delete-dialog"
import { useDeleteEntityName } from "../api/entity-plural.mutations"
import type { EntityName } from "../types/entity-plural.schemas"

/* A mesma confirmação na lista e nos detalhes. */
export function EntityPluralDeleteDialog({
  item,
  onClose,
  onDeleted,
}: {
  item: EntityName | null
  onClose: () => void
  /* Só roda se a pessoa ainda estiver na tela quando a exclusão terminar. */
  onDeleted?: () => void
}) {
  const remove = useDeleteEntityName()

  function close() {
    remove.reset()
    onClose()
  }

  return (
    <AppDeleteDialog
      open={item !== null}
      title={item ? `Excluir ${item.name}?` : ""}
      description="{{O}} {{singular}} some da lista e das buscas. Não dá para desfazer por aqui."
      isPending={remove.isPending}
      error={remove.error}
      onClose={close}
      onConfirm={() => {
        if (!item) return
        remove.mutate(item, {
          onSuccess: () => {
            close()
            onDeleted?.()
          },
        })
      }}
    />
  )
}
