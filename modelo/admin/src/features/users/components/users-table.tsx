import { useIsFetching, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useMemo, useState } from "react"
import { AppActiveBadge } from "@/shared/components/app-active-badge"
import {
  AppTable,
  AppTableSkeleton,
  AppTableTruncatedText,
  bindAppTableToUrl,
  createAppColumnHelper,
  useAppTable,
} from "@/shared/components/app-table"
import { RequestError } from "@/shared/components/request-error"
import { usersKeys, usersQueryOptions } from "../api/users.queries"
import type { UserItem, UsersPage, UsersSearch } from "../types/users.schemas"
import {
  type UserAccessRequest,
  UsersAccessDialog,
} from "./users-access-dialog"
import { UsersRowActions } from "./users-row-actions"

const columnLabels = {
  userName: "Nome",
  userEmail: "E-mail",
  isActive: "Situação",
  subject: "ID no Keycloak",
}

type SearchChange = (search: UsersSearch, options: { replace: boolean }) => void

export function UsersTable({
  search,
  onSearchChange,
  currentUserId,
}: {
  search: UsersSearch
  onSearchChange: SearchChange
  /* O administrador que entrou, que não pode desativar a própria conta. */
  currentUserId: string
}) {
  const query = useQuery(usersQueryOptions(search))

  /* A falha de uma releitura mantém a tabela na tela (TAB-08). */
  if (query.isError && !query.data)
    return (
      <RequestError
        error={query.error}
        kind="read"
        onRetry={() => void query.refetch()}
      />
    )
  if (!query.data)
    return (
      <AppTableSkeleton rows={Math.min(search.porPagina, 20)} columns={4} />
    )
  return (
    <UsersTableView
      page={query.data}
      isPlaceholder={query.isPlaceholderData}
      search={search}
      onSearchChange={onSearchChange}
      currentUserId={currentUserId}
    />
  )
}

function UsersTableView({
  page,
  isPlaceholder,
  search,
  onSearchChange,
  currentUserId,
}: {
  page: UsersPage
  /* A página anterior fica na tela enquanto a pedida carrega (TAB-03). */
  isPlaceholder: boolean
  search: UsersSearch
  onSearchChange: SearchChange
  currentUserId: string
}) {
  const queryClient = useQueryClient()
  const refreshing = useIsFetching({ queryKey: usersKeys.lists() }) > 0
  const [request, setRequest] = useState<UserAccessRequest | null>(null)

  /* Um link salvo pode apontar além da última página; a última toma o lugar dela. */
  const lastPage =
    !isPlaceholder && page.page > page.totalPages ? page.totalPages : undefined
  useEffect(() => {
    if (lastPage)
      onSearchChange(
        { pagina: lastPage, porPagina: search.porPagina },
        { replace: true }
      )
  }, [lastPage, search.porPagina, onSearchChange])

  const columns = useMemo(() => {
    const column = createAppColumnHelper<UserItem>()
    return column.columns([
      column.accessor("userName", {
        header: "Nome",
        meta: { type: "text", main: true },
        enableHiding: false,
        cell: ({ getValue }) => (
          <AppTableTruncatedText>{getValue()}</AppTableTruncatedText>
        ),
      }),
      column.accessor("userEmail", {
        header: "E-mail",
        meta: { type: "text" },
      }),
      column.accessor("isActive", {
        header: "Situação",
        meta: { type: "status" },
        cell: ({ getValue }) => <AppActiveBadge active={getValue()} />,
      }),
      column.accessor("subject", {
        header: "ID no Keycloak",
        meta: { type: "identifier" },
      }),
      column.display({
        id: "actions",
        header: () => <span className="sr-only">Ações</span>,
        meta: { type: "actions" },
        cell: ({ row }) => {
          const user = row.original
          return (
            <UsersRowActions
              user={user}
              isOwnRow={user.id === currentUserId}
              onAction={(action) => {
                if (action === "end-sessions")
                  void queryClient.invalidateQueries({
                    queryKey: usersKeys.lists(),
                  })
                setRequest({ userId: user.id, action })
              }}
            />
          )
        },
      }),
    ])
  }, [currentUserId, queryClient])

  const { tableOptions } = bindAppTableToUrl(search, (changes, options) =>
    onSearchChange(
      {
        pagina: changes.pagina ?? search.pagina,
        porPagina: changes.porPagina ?? search.porPagina,
      },
      options
    )
  )

  const table = useAppTable({
    data: page.items,
    columns,
    getRowId: (user) => user.id,
    rowCount: page.total,
    enableSorting: false,
    initialState: { columnVisibility: { subject: false } },
    ...tableOptions,
  })

  return (
    <>
      <AppTable
        table={table}
        columnLabels={columnLabels}
        emptyMessage={
          page.total === 0
            ? "Nenhum usuário vinculado."
            : "Esta página não tem usuários."
        }
        pagination={{ itemName: "usuários" }}
      />
      <UsersAccessDialog
        request={request}
        users={page.items}
        currentUserId={currentUserId}
        checking={refreshing}
        onClose={() => setRequest(null)}
      />
    </>
  )
}
