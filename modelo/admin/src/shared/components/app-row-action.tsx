import type { LucideIcon } from "lucide-react"
import { useRef, useState } from "react"
import { Button } from "@/shared/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/shared/components/ui/tooltip"
import { cn } from "@/shared/lib/utils"

/*
 * Desligado, mantém o foco por aria-disabled; um toque abre o motivo, porque no toque não há passar o mouse. O navegador
 * do celular avisa mesmo assim que "o mouse saiu", logo depois do toque: esse aviso não fecha o motivo.
 */
export function AppRowAction({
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
  const byTouch = useRef(false)
  const disabled = disabledReason !== undefined
  return (
    <Tooltip
      open={open}
      onOpenChange={(next, details) => {
        if (byTouch.current && details.reason === "trigger-hover")
          details.cancel()
        else setOpen(next)
      }}
    >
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
        closeOnClick={!disabled}
        onPointerEnter={(event) => {
          byTouch.current = event.pointerType === "touch"
        }}
        onClick={disabled ? () => setOpen(true) : onClick}
      >
        <Icon />
        <span className="sr-only">
          {label}: {itemName}
          {disabled && `. ${disabledReason.replace(/\.$/, "")}.`}
        </span>
      </TooltipTrigger>
      <TooltipContent>{disabledReason ?? label}</TooltipContent>
    </Tooltip>
  )
}
