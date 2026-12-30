import {
  LogOutIcon,
  type LucideIcon,
  UserCheckIcon,
  UserXIcon,
} from "lucide-react"
import { useState } from "react"
import { Button } from "@/shared/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/shared/components/ui/tooltip"
import { cn } from "@/shared/lib/utils"
import type { UserAccessAction, UserItem } from "../types/users.schemas"

export const ownDeactivationReason =
  "Peça a outro administrador para desativar a sua conta"

/* Desligado, mantém o foco por aria-disabled; um toque abre o motivo, porque no toque não há passar o mouse. */
function RowAction({
  label,
  itemName,
  icon: Icon,
  onClick,
  disabledReason,
  destructive = false,
}: {
  label: string
  itemName: string
  icon: LucideIcon
  onClick: () => void
  disabledReason?: string
  destructive?: boolean
}) {
  const [open, setOpen] = useState(false)
  const disabled = disabledReason !== undefined
  return (
    <Tooltip open={open} onOpenChange={setOpen}>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className={cn(
              "text-muted-foreground",
              destructive && "text-destructive hover:text-destructive",
              disabled && "cursor-not-allowed opacity-50"
            )}
          />
        }
        aria-disabled={disabled || undefined}
        onClick={disabled ? () => setOpen(true) : onClick}
      >
        <Icon />
        <span className="sr-only">
          {label}: {itemName}
          {disabled && `. ${disabledReason}.`}
        </span>
      </TooltipTrigger>
      <TooltipContent>{disabledReason ?? label}</TooltipContent>
    </Tooltip>
  )
}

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
        <RowAction
          label="Encerrar sessões"
          itemName={user.userName}
          icon={LogOutIcon}
          onClick={() => onAction("end-sessions")}
        />
      )}
      {/* Um lugar só para desativar e reativar mantém o nó, e o foco volta para ele. */}
      {user.isActive ? (
        <RowAction
          key="access"
          label="Desativar"
          itemName={user.userName}
          icon={UserXIcon}
          destructive
          disabledReason={isOwnRow ? ownDeactivationReason : undefined}
          onClick={() => onAction("deactivate")}
        />
      ) : (
        <RowAction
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
