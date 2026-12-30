import { useState } from "react"
import { ActionRequestError } from "@/shared/components/action-request-error"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/components/ui/alert-dialog"

/* Pergunta antes de excluir (MOD-01) e fica aberta até a API responder: durante a gravação não fecha nem repete, e a
   falha aparece nela. Quem fecha depois do sucesso é a tela. */
export function AppDeleteDialog({
  open,
  title,
  description,
  isPending,
  error,
  onConfirm,
  onClose,
  confirmLabel = "Excluir",
}: {
  open: boolean
  /* A pergunta, com o nome do registro: "Excluir Padaria Central?". */
  title: string
  /* O que acontece com ele (MOD-02). */
  description: string
  isPending: boolean
  error: unknown
  onConfirm: () => void
  onClose: () => void
  confirmLabel?: string
}) {
  /* A tela esquece o registro ao fechar; os textos ficam enquanto a janela some. */
  const [shown, setShown] = useState({ title, description })
  if (open && (title !== shown.title || description !== shown.description))
    setShown({ title, description })

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !isPending) onClose()
      }}
    >
      <AlertDialogContent>
        {/* Um nome longo sem espaço quebra dentro da janela. */}
        <AlertDialogHeader className="min-w-0">
          <AlertDialogTitle className="wrap-anywhere">
            {shown.title}
          </AlertDialogTitle>
          <AlertDialogDescription className="wrap-anywhere">
            {shown.description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {Boolean(error) && <ActionRequestError error={error} />}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={isPending}
            onClick={() => {
              if (!isPending) onConfirm()
            }}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
