import { CircleCheckIcon, CircleMinusIcon } from "lucide-react"
import { Badge } from "@/shared/components/ui/badge"

/* Texto e ícone levam o estado; a cor só ajuda (CMP-07). */
export function UsersStatusBadge({ isActive }: { isActive: boolean }) {
  return isActive ? (
    <Badge
      variant="outline"
      className="border-success/30 bg-success/10 text-success"
    >
      <CircleCheckIcon />
      Ativo
    </Badge>
  ) : (
    <Badge variant="secondary" className="text-muted-foreground">
      <CircleMinusIcon />
      Inativo
    </Badge>
  )
}
