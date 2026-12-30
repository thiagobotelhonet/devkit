import { Link } from "@tanstack/react-router"
import { isHttpError } from "@/shared/api/client"
import { AppRecordGone } from "@/shared/components/app-record-gone"
import { buttonVariants } from "@/shared/components/ui/button"

/* O endereço que nunca foi de ninguém e o que foi excluído têm a mesma resposta. */
export const isEntityNameGone = (id: string, error: unknown) =>
  id === "" || isHttpError(error, 404)

export function EntityPluralGone() {
  return (
    <AppRecordGone
      title="{{Singular}} não encontrad{{o}}"
      description="Pode ter sido excluíd{{o}}, ou o endereço está errado."
    >
      <Link to="/{{slug}}" className={buttonVariants({ variant: "outline" })}>
        Ver {{plural}}
      </Link>
    </AppRecordGone>
  )
}
