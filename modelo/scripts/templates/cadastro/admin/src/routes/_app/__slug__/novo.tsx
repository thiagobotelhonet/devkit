import { createFileRoute } from "@tanstack/react-router"
import { useCreateEntityName } from "@/features/entity-plural/api/entity-plural.mutations"
import { EntityPluralForm } from "@/features/entity-plural/components/entity-plural-form"
import { AppPageBar } from "@/shared/components/app-page-bar"
import { useGoBack } from "@/shared/hooks/use-go-back"

export const Route = createFileRoute("/_app/{{slug}}/novo")({
  staticData: { title: "Nov{{o}} {{singular}}", crumb: "Nov{{o}}" },
  component: EntityNameCreatePage,
})

function EntityNameCreatePage() {
  const navigate = Route.useNavigate()
  const create = useCreateEntityName()
  const goBack = useGoBack(() => void navigate({ to: "/{{slug}}" }))
  return (
    <>
      <AppPageBar onBack={goBack} />
      <EntityPluralForm
        error={create.error}
        onSave={create.mutateAsync}
        onCancel={goBack}
        onSaved={(item) =>
          void navigate({
            to: "/{{slug}}/$id",
            params: { id: item.id },
            replace: true,
            ignoreBlocker: true,
          })
        }
      />
    </>
  )
}
