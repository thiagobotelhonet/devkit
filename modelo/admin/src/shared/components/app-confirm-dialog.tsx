import { useState } from "react"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/components/ui/alert-dialog"
import { Button } from "@/shared/components/ui/button"

export type AppConfirmation = {
  /* A pergunta: "Desativar usuário?". */
  title: string
  /* O efeito, ou o registro em que a ação age (MOD-02). */
  description: string
  confirmLabel: string
  /* "Voltar" quando a própria confirmação é um "Cancelar …", para os dois
     botões nunca terem o mesmo nome. */
  dismissLabel?: string
  destructive?: boolean
  onConfirm: () => void
}

/* Pergunta antes de uma ação cujo efeito sai da tela (MOD-01). Fica aberta
   enquanto `confirmation` existe; confirmar roda o `onConfirm` e fecha. Os
   textos da última confirmação ficam enquanto a janela some, senão ela
   fecharia vazia. */
export function AppConfirmDialog({
  confirmation,
  onClose,
}: {
  confirmation: AppConfirmation | null
  onClose: () => void
}) {
  const [shown, setShown] = useState(confirmation)
  if (confirmation && confirmation !== shown) setShown(confirmation)
  const texts = confirmation ?? shown

  return (
    <AlertDialog
      open={confirmation !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <AlertDialogContent>
        {/* Um nome longo sem espaço quebra dentro da janela, em vez de
            alargá-la e empurrar os botões para fora. */}
        <AlertDialogHeader className="min-w-0">
          <AlertDialogTitle className="wrap-anywhere">
            {texts?.title}
          </AlertDialogTitle>
          <AlertDialogDescription className="wrap-anywhere">
            {texts?.description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel type="button">
            {texts?.dismissLabel ?? "Cancelar"}
          </AlertDialogCancel>
          <Button
            type="button"
            variant={texts?.destructive ? "destructive" : "default"}
            onClick={() => {
              confirmation?.onConfirm()
              onClose()
            }}
          >
            {texts?.confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
