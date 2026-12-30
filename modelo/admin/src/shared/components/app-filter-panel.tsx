import { ListFilterIcon } from "lucide-react"
import { useState } from "react"
import { Badge } from "@/shared/components/ui/badge"
import { Button } from "@/shared/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/shared/components/ui/popover"

/* Os filtros de uma lista, num botão que diz quantos estão ligados. Cada campo vale na hora; Limpar volta todos ao padrão
   e fecha, para a pessoa ver a lista. */
export function AppFilterPanel({
  activeCount,
  onClear,
  children,
}: {
  activeCount: number
  onClear: () => void
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button variant="outline" />}>
        <ListFilterIcon />
        {/* No celular fica o ícone, como no botão Colunas, para a busca caber. */}
        <span className="sr-only sm:not-sr-only">Filtros</span>
        {activeCount > 0 && (
          <>
            <Badge aria-hidden="true">{activeCount}</Badge>
            <span className="sr-only">
              , {activeCount} {activeCount === 1 ? "ligado" : "ligados"}
            </span>
          </>
        )}
      </PopoverTrigger>
      <PopoverContent align="start" className="gap-4 p-4">
        <PopoverTitle>Filtros</PopoverTitle>
        {children}
        <Button
          variant="outline"
          disabled={activeCount === 0}
          onClick={() => {
            onClear()
            setOpen(false)
          }}
        >
          Limpar filtros
        </Button>
      </PopoverContent>
    </Popover>
  )
}
