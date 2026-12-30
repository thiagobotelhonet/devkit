import { useQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { useState } from "react"
import { useUpdateEntityName } from "@/features/entity-plural/api/entity-plural.mutations"
import { entityNameQueryOptions } from "@/features/entity-plural/api/entity-plural.queries"
import { EntityPluralDetailsSkeleton } from "@/features/entity-plural/components/entity-plural-details"
import { EntityPluralForm } from "@/features/entity-plural/components/entity-plural-form"
import {
  EntityPluralGone,
  isEntityNameGone,
} from "@/features/entity-plural/components/entity-plural-gone"
import type { EntityName } from "@/features/entity-plural/types/entity-plural.schemas"
import { AppPageBar } from "@/shared/components/app-page-bar"
import { RequestError } from "@/shared/components/request-error"
import { useGoBack } from "@/shared/hooks/use-go-back"
import { guidParam } from "@/shared/lib/route-params"

export const Route = createFileRoute("/_app/{{slug}}/$id/editar")({
  staticData: { title: "Editar {{singular}}", crumb: "Editar" },
  params: { parse: ({ id }) => ({ id: guidParam(id) }) },
  loader: ({ context, params }) => {
    if (params.id)
      void context.queryClient
        .query(entityNameQueryOptions(params.id))
        .catch(() => {})
  },
  component: EntityNameEditPage,
})

function EntityNameEditPage() {
  const { id } = Route.useParams()
  const navigate = Route.useNavigate()
  const query = useQuery(entityNameQueryOptions(id))
  const goBack = useGoBack(
    () => void navigate({ to: "/{{slug}}/$id", params: { id } })
  )

  /*
   * O formulário abre com o que a API acabou de responder e fica com essa cópia: uma releitura em segundo plano não
   * troca o que a pessoa digita nem a versão, que é o que acusa a gravação de outra pessoa.
   */
  const [opened, setOpened] = useState<EntityName>()
  if (!opened && query.data && !query.isFetching) setOpened(query.data)

  if (!opened && isEntityNameGone(id, query.error)) return <EntityPluralGone />
  return (
    <>
      <AppPageBar onBack={goBack} />
      {opened ? (
        <EditForm
          key={opened.version}
          item={opened}
          onCancel={goBack}
          onSaved={() =>
            void navigate({
              to: "/{{slug}}/$id",
              params: { id },
              replace: true,
              ignoreBlocker: true,
            })
          }
          onReload={() => {
            void query.refetch()
            setOpened(undefined)
          }}
        />
      ) : query.isError && !query.isFetching ? (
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

function EditForm({
  item,
  ...actions
}: {
  item: EntityName
  onCancel: () => void
  onSaved: () => void
  onReload: () => void
}) {
  const update = useUpdateEntityName(item)
  return (
    <EntityPluralForm
      item={item}
      error={update.error}
      onSave={update.mutateAsync}
      {...actions}
    />
  )
}
