import { useState } from "react"
import { toast } from "sonner"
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
import { useUpdateUserAccess } from "../api/users.mutations"
import type {
  UserAccessAction,
  UserAccessChange,
  UserItem,
} from "../types/users.schemas"

export type UserAccessRequest = { userId: string; action: UserAccessAction }

const keycloakSessionsHint =
  "A sessão no Keycloak continua: para encerrá-la, abra Users, a pessoa, aba Sessions, no console do Keycloak."

const accessActions: Record<
  UserAccessAction,
  {
    title: (name: string) => string
    description: (isOwnRow: boolean) => string
    confirmLabel: string
    success: string
    change: UserAccessChange
    destructive: boolean
  }
> = {
  deactivate: {
    title: (name) => `Desativar ${name}?`,
    description: () =>
      "A pessoa perde o acesso ao Devkit Produto na hora, mesmo com uma sessão aberta. Dá para reativar depois.",
    confirmLabel: "Desativar",
    success: "Usuário desativado.",
    change: { isActive: false, revokeTokens: false },
    destructive: true,
  },
  reactivate: {
    title: (name) => `Reativar ${name}?`,
    description: () =>
      "A pessoa volta a entrar no Devkit Produto com a conta do Keycloak.",
    confirmLabel: "Reativar",
    success: "Usuário reativado.",
    change: { isActive: true, revokeTokens: false },
    destructive: false,
  },
  "end-sessions": {
    title: (name) => `Encerrar as sessões de ${name}?`,
    description: (isOwnRow) =>
      `${
        isOwnRow
          ? "Os acessos que o Devkit Produto já recebeu para a sua conta, inclusive o desta aba, deixam de valer na API."
          : "Os acessos que o Devkit Produto já recebeu para esta conta deixam de valer na API."
      } ${keycloakSessionsHint}`,
    confirmLabel: "Encerrar sessões",
    success: "Sessões encerradas no Devkit Produto.",
    change: { isActive: true, revokeTokens: true },
    destructive: true,
  },
}

/* Encerrar sessões envia isActive: true, então espera a lista atualizada, ou poderia reativar alguém. */
export function UsersAccessDialog({
  request,
  users,
  currentUserId,
  checking,
  onClose,
}: {
  request: UserAccessRequest | null
  users: UserItem[]
  currentUserId: string
  checking: boolean
  onClose: () => void
}) {
  const update = useUpdateUserAccess()
  const [shown, setShown] = useState(request)
  if (request && request !== shown) setShown(request)
  const current = request ?? shown
  const texts = current ? accessActions[current.action] : undefined
  const user = users.find((item) => item.id === current?.userId)
  const isOwnRow = user?.id === currentUserId
  const noLongerActive = current?.action === "end-sessions" && !user?.isActive
  const blocked =
    noLongerActive || (current?.action === "end-sessions" && checking)

  function close() {
    if (update.isPending) return
    update.reset()
    onClose()
  }

  function confirm() {
    if (!request || !texts || blocked || update.isPending) return
    update.mutate(
      { userId: request.userId, change: texts.change },
      {
        onSuccess: () => {
          toast.success(texts.success)
          update.reset()
          onClose()
        },
      }
    )
  }

  return (
    <AlertDialog
      open={request !== null}
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {user && texts?.title(user.userName)}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {noLongerActive && !checking
              ? "Esta conta não está mais ativa: outro administrador a desativou. Não há sessão para encerrar."
              : texts?.description(isOwnRow)}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {update.isError && <ActionRequestError error={update.error} />}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={update.isPending}>
            Cancelar
          </AlertDialogCancel>
          <AlertDialogAction
            variant={texts?.destructive ? "destructive" : "default"}
            disabled={blocked || update.isPending}
            onClick={confirm}
          >
            {texts?.confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
