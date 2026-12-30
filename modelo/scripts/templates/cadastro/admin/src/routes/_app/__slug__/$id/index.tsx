import { useQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { PencilIcon, Trash2Icon } from "lucide-react"
import { useState } from "react"
import { entityNameQueryOptions } from "@/features/entity-plural/api/entity-plural.queries"
import { EntityPluralDeleteDialog } from "@/features/entity-plural/components/entity-plural-delete-dialog"
import {
  EntityPluralDetails,
  EntityPluralDetailsSkeleton,
} from "@/features/entity-plural/components/entity-plural-details"
import {
  EntityPluralGone,
  isEntityNameGone,
} from "@/features/entity-plural/components/entity-plural-gone"
import { AppPageBar } from "@/shared/components/app-page-bar"
import { RequestError } from "@/shared/components/request-error"
import { Button, buttonVariants } from "@/shared/components/ui/button"
import { useGoBack } from "@/shared/hooks/use-go-back"
import { guidParam } from "@/shared/lib/route-params"

export const Route = createFileRoute("/_app/{{slug}}/$id/")({
  staticData: { title: "{{Singular}}", crumb: "Detalhes" },
  params: { parse: ({ id }) => ({ id: guidParam(id) }) },
  loader: ({ context, params }) => {
    if (params.id)
      void context.queryClient
        .query(entityNameQueryOptions(params.id))
        .catch(() => {})
  },
  component: EntityNameDetailsPage,
})

function EntityNameDetailsPage() {
  const { id } = Route.useParams()
  const navigate = Route.useNavigate()
  const query = useQuery(entityNameQueryOptions(id))
  const [isDeleting, setIsDeleting] = useState(false)
  const goToList = () => void navigate({ to: "/{{slug}}", replace: true })
  const goBack = useGoBack(goToList)
  const item = query.data

  if (isEntityNameGone(id, query.error)) return <EntityPluralGone />
  return (
    <>
      <AppPageBar onBack={goBack}>
        {item && (
          <>
            <Button variant="outline" onClick={() => setIsDeleting(true)}>
              <Trash2Icon />
              Excluir
            </Button>
            <Link
              to="/{{slug}}/$id/editar"
              params={{ id }}
              className={buttonVariants()}
            >
              <PencilIcon />
              Editar
            </Link>
          </>
        )}
      </AppPageBar>
      {item ? (
        <>
          <EntityPluralDetails item={item} />
          <EntityPluralDeleteDialog
            item={isDeleting ? item : null}
            onClose={() => setIsDeleting(false)}
            onDeleted={goToList}
          />
        </>
      ) : query.isError ? (
        <RequestError
          kind="read"
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <EntityPluralDetailsSkeleton />
      )}
    </>
  )
}
