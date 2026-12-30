import { ArrowLeftIcon } from "lucide-react"
import { Button } from "@/shared/components/ui/button"

/* A primeira linha de uma tela que se abre a partir de outra: Voltar à esquerda, ações à direita. Fica igual ao carregar,
   com o dado e na falha, para o Voltar não mudar de lugar. */
export function AppPageBar({
  backLabel = "Voltar",
  onBack,
  children,
}: {
  backLabel?: string
  onBack: () => void
  children?: React.ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
      <Button variant="ghost" onClick={onBack}>
        <ArrowLeftIcon />
        {backLabel}
      </Button>
      {children && (
        <div className="flex flex-wrap items-center gap-2">{children}</div>
      )}
    </div>
  )
}
