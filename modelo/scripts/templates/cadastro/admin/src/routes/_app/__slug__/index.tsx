import { createFileRoute, Link, stripSearchParams } from "@tanstack/react-router"
import { PlusIcon } from "lucide-react"
import { useCallback } from "react"
import { entityPluralQueryOptions } from "@/features/entity-plural/api/entity-plural.queries"
import { EntityPluralTable } from "@/features/entity-plural/components/entity-plural-table"
import {
  defaultEntityPluralSearch,
  type EntityPluralSearch,
  entityPluralSearchSchema,
} from "@/features/entity-plural/types/entity-plural.schemas"
import { buttonVariants } from "@/shared/components/ui/button"

export const Route = createFileRoute("/_app/{{slug}}/")({
  staticData: { title: "{{Plural}}" },
  validateSearch: entityPluralSearchSchema,
  search: { middlewares: [stripSearchParams(defaultEntityPluralSearch)] },
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => {
    void context.queryClient
      .query(entityPluralQueryOptions(deps))
      .catch(() => {})
  },
  component: EntityPluralPage,
})

function EntityPluralPage() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const changeSearch = useCallback(
    (
      changes: Partial<EntityPluralSearch>,
      { replace }: { replace: boolean }
    ) =>
      void navigate({
        search: (current) => ({ ...current, ...changes }),
        replace,
      }),
    [navigate]
  )
  return (
    <>
      <div className="flex justify-end">
        <Link to="/{{slug}}/novo" className={buttonVariants()}>
          <PlusIcon />
          Nov{{o}} {{singular}}
        </Link>
      </div>
      <EntityPluralTable search={search} onSearchChange={changeSearch} />
    </>
  )
}
