import { CircleHelpIcon } from "lucide-react"
import { Button } from "@/shared/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/shared/components/ui/tooltip"
import { cn } from "@/shared/lib/utils"

/* Ajuda que não cabe no campo (FRM-25): um ícone pequeno ao lado do rótulo,
   com o texto num balão que abre no passar do mouse e no foco do teclado. O
   texto é o nome acessível do botão, para o leitor de tela ouvir a ajuda no
   foco: o Base UI não liga o balão ao gatilho por aria-describedby. O `label`
   diz do que a ajuda trata, porque o ícone sozinho não diz nada fora de
   contexto. */
export function AppHelpTip({
  text,
  label,
  className,
}: {
  text: string
  label?: string
  className?: string
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className={cn("size-5 text-muted-foreground", className)}
          />
        }
        aria-label={label ? `${label}: ${text}` : text}
      >
        <CircleHelpIcon aria-hidden="true" className="size-3.5" />
      </TooltipTrigger>
      <TooltipContent>{text}</TooltipContent>
    </Tooltip>
  )
}
