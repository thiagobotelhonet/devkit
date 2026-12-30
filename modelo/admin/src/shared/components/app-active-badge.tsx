import { CircleCheckIcon, CircleMinusIcon } from "lucide-react"
import { Badge } from "@/shared/components/ui/badge"

/* A situação de um cadastro. Texto e ícone levam o estado; a cor só ajuda (CMP-07). */
export function AppActiveBadge({
  active,
  feminine = false,
}: {
  active: boolean
  /* "Ativa", para uma categoria ou uma marca. */
  feminine?: boolean
}) {
  return active ? (
    <Badge
      variant="outline"
      className="border-success/30 bg-success/10 text-success"
    >
      <CircleCheckIcon />
      {feminine ? "Ativa" : "Ativo"}
    </Badge>
  ) : (
    <Badge variant="secondary" className="text-muted-foreground">
      <CircleMinusIcon />
      {feminine ? "Inativa" : "Inativo"}
    </Badge>
  )
}
