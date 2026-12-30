import { LogOutIcon, UserCheckIcon, UserXIcon } from "lucide-react"
import { AppRowAction } from "@/shared/components/app-row-action"
import type { UserAccessAction, UserItem } from "../types/users.schemas"

export const ownDeactivationReason =
  "Peça a outro administrador para desativar a sua conta"

export function UsersRowActions({
  user,
  isOwnRow,
  onAction,
}: {
  user: UserItem
  isOwnRow: boolean
  onAction: (action: UserAccessAction) => void
}) {
  return (
    <div className="flex items-center justify-end gap-1">
      {user.isActive && (
        <AppRowAction
          label="Encerrar sessões"
          itemName={user.userName}
          icon={LogOutIcon}
          onClick={() => onAction("end-sessions")}
        />
      )}
      {/* Um lugar só para desativar e reativar mantém o nó, e o foco volta para ele. */}
      {user.isActive ? (
        <AppRowAction
          key="access"
          label="Desativar"
          itemName={user.userName}
          icon={UserXIcon}
          destructive
          disabledReason={isOwnRow ? ownDeactivationReason : undefined}
          onClick={() => onAction("deactivate")}
        />
      ) : (
        <AppRowAction
          key="access"
          label="Reativar"
          itemName={user.userName}
          icon={UserCheckIcon}
          onClick={() => onAction("reactivate")}
        />
      )}
    </div>
  )
}
