import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { PencilIcon, Trash2Icon } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { AppActiveBadge } from "@/shared/components/app-active-badge"
import { AppFilterPanel } from "@/shared/components/app-filter-panel"
import { AppRowAction, AppRowLink } from "@/shared/components/app-row-action"
import {
  AppTable,
  AppTableSkeleton,
  AppTableSortableHeader,
  AppTableTruncatedText,
  bindAppTableToUrl,
  createAppColumnHelper,
  useAppTable,
} from "@/shared/components/app-table"
import { AppSegmentedControl } from "@/shared/components/form/app-segmented-control"
import { RequestError } from "@/shared/components/request-error"
import { Button, buttonVariants } from "@/shared/components/ui/button"
import { Field, FieldLabel } from "@/shared/components/ui/field"
import { formatDateTime } from "@/shared/lib/format"
import { entityPluralQueryOptions } from "../api/entity-plural.queries"
import type {
  EntityName,
  EntityPluralPage,
  EntityPluralSearch,
} from "../types/entity-plural.schemas"
import { EntityPluralDeleteDialog } from "./entity-plural-delete-dialog"

const columnLabels = {
  name: "Nome",
  isActive: "Situação",
  createdAt: "Criad{{o}} em",
}

type SearchChange = (
  changes: Partial<EntityPluralSearch>,
  options: { replace: boolean }
) => void

type TableProps = { search: EntityPluralSearch; onSearchChange: SearchChange }

export function EntityPluralTable({ search, onSearchChange }: TableProps) {
  const query = useQuery(entityPluralQueryOptions(search))

  if (query.data)
    return (
      <EntityPluralTableView
        page={query.data}
        isPlaceholder={query.isPlaceholderData}
        search={search}
        onSearchChange={onSearchChange}
      />
    )
  if (query.isError)
    return (
      <RequestError
        kind="read"
        error={query.error}
        onRetry={() => void query.refetch()}
      />
    )
  return <AppTableSkeleton rows={8} columns={4} search />
}

function EntityPluralTableView({
  page,
  isPlaceholder,
  search,
  onSearchChange,
}: TableProps & {
  page: EntityPluralPage
  /* A página anterior fica na tela enquanto a pedida carrega (TAB-03). */
  isPlaceholder: boolean
}) {
  const [deleting, setDeleting] = useState<EntityName | null>(null)
  const isFiltered = search.q.trim() !== "" || search.situacao !== undefined
  const clearFilters = () =>
    onSearchChange(
      { q: "", situacao: undefined, pagina: 1 },
      { replace: false }
    )

  /* Um link salvo, ou a exclusão da última linha, pode deixar a página além do fim: a última toma o lugar dela. */
  const lastPage =
    !isPlaceholder && page.page > page.totalPages && page.totalPages > 0
      ? page.totalPages
      : undefined
  useEffect(() => {
    if (lastPage) onSearchChange({ pagina: lastPage }, { replace: true })
  }, [lastPage, onSearchChange])

  const columns = useMemo(() => {
    const column = createAppColumnHelper<EntityName>()
    return column.columns([
      column.accessor("name", {
        header: ({ header }) => (
          <AppTableSortableHeader header={header} label={columnLabels.name} />
        ),
        meta: { type: "text", main: true },
        enableHiding: false,
        cell: ({ row }) => (
          <Link
            to="/{{slug}}/$id"
            params={{ id: row.original.id }}
            className="block font-medium hover:underline"
          >
            <AppTableTruncatedText>{row.original.name}</AppTableTruncatedText>
          </Link>
        ),
      }),
      column.accessor("isActive", {
        header: columnLabels.isActive,
        enableSorting: false,
        meta: { type: "status" },
        cell: ({ getValue }) => (
          <AppActiveBadge active={getValue()}{{feminino}} />
        ),
      }),
      column.accessor("createdAt", {
        header: ({ header }) => (
          <AppTableSortableHeader
            header={header}
            label={columnLabels.createdAt}
          />
        ),
        meta: { type: "datetime", wideOnly: true },
        cell: ({ getValue }) => formatDateTime(getValue()),
      }),
      column.display({
        id: "actions",
        header: () => <span className="sr-only">Ações</span>,
        meta: { type: "actions" },
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1">
            <AppRowLink
              label="Editar"
              itemName={row.original.name}
              icon={PencilIcon}
              to="/{{slug}}/$id/editar"
              params={{ id: row.original.id }}
            />
            <AppRowAction
              label="Excluir"
              itemName={row.original.name}
              icon={Trash2Icon}
              destructive
              onClick={() => setDeleting(row.original)}
            />
          </div>
        ),
      }),
    ])
  }, [])

  const { tableOptions, search: searchBox } = bindAppTableToUrl(
    search,
    onSearchChange
  )
  const table = useAppTable({
    data: page.items,
    columns,
    getRowId: (item) => item.id,
    rowCount: page.total,
    ...tableOptions,
  })

  return (
    <>
      <AppTable
        table={table}
        columnLabels={columnLabels}
        search={{ label: "Buscar por nome", ...searchBox }}
        filters={
          <AppFilterPanel
            activeCount={search.situacao ? 1 : 0}
            onClear={() =>
              onSearchChange(
                { situacao: undefined, pagina: 1 },
                { replace: false }
              )
            }
          >
            <Field>
              <FieldLabel id="filtro-situacao">Situação</FieldLabel>
              <AppSegmentedControl
                id="filtro-situacao-opcao"
                aria-labelledby="filtro-situacao"
                value={search.situacao ?? "tod{{o}}s"}
                options={[
                  { value: "tod{{o}}s", label: "Tod{{o}}s" },
                  { value: "ativ{{o}}s", label: "Ativ{{o}}s" },
                  { value: "inativ{{o}}s", label: "Inativ{{o}}s" },
                ]}
                onValueChange={(value) =>
                  onSearchChange(
                    {
                      situacao: value === "tod{{o}}s" ? undefined : value,
                      pagina: 1,
                    },
                    { replace: false }
                  )
                }
              />
            </Field>
          </AppFilterPanel>
        }
        emptyMessage={
          isFiltered ? (
            <EmptyList text="Nada encontrado com essa busca e esses filtros.">
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Limpar busca e filtros
              </Button>
            </EmptyList>
          ) : (
            <EmptyList text="{{Nenhum}} {{singular}} cadastrad{{o}} ainda.">
              <Link
                to="/{{slug}}/novo"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Cadastrar {{o}} primeir{{o}}
              </Link>
            </EmptyList>
          )
        }
        pagination={{ itemName: "{{plural}}" }}
      />
      <EntityPluralDeleteDialog
        item={deleting}
        onClose={() => setDeleting(null)}
      />
    </>
  )
}

/* Lista vazia diz por que está vazia e qual é a saída (TAB-12). */
function EmptyList({
  text,
  children,
}: {
  text: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-3 py-6">
      <p className="text-muted-foreground">{text}</p>
      {children}
    </div>
  )
}
