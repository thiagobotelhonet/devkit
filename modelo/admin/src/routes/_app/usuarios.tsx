import {
  createFileRoute,
  redirect,
  stripSearchParams,
} from "@tanstack/react-router"
import { isAdministrator } from "@/features/auth/types/auth.schemas"
import { usersQueryOptions } from "@/features/users/api/users.queries"
import { UsersLinkDialog } from "@/features/users/components/users-link-dialog"
import { UsersTable } from "@/features/users/components/users-table"
import {
  defaultUsersSearch,
  usersSearchSchema,
} from "@/features/users/types/users.schemas"

export const Route = createFileRoute("/_app/usuarios")({
  staticData: { title: "Usuários" },
  validateSearch: usersSearchSchema,
  search: { middlewares: [stripSearchParams(defaultUsersSearch)] },
  beforeLoad: ({ context }) => {
    if (!isAdministrator(context.user.roles))
      throw redirect({ to: "/sem-acesso", replace: true })
  },
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => {
    void context.queryClient.query(usersQueryOptions(deps)).catch(() => {})
  },
  component: UsersPage,
})

function UsersPage() {
  const search = Route.useSearch()
  const { user } = Route.useRouteContext()
  const navigate = Route.useNavigate()
  return (
    <>
      <div className="flex justify-end">
        <UsersLinkDialog />
      </div>
      <UsersTable
        search={search}
        currentUserId={user.id}
        onSearchChange={(next, { replace }) =>
          void navigate({ search: next, replace })
        }
      />
    </>
  )
}
