import {
  columnVisibilityFeature,
  createTableHook,
  FlexRender,
  functionalUpdate,
  type Header,
  metaHelper,
  type PaginationState,
  type ReactTable,
  type RowData,
  rowPaginationFeature,
  rowSortingFeature,
  type SortingState,
  tableFeatures,
  type Updater,
} from "@tanstack/react-table"
import {
  ArrowDownIcon,
  ArrowUpDownIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  Columns3Icon,
} from "lucide-react"
import { useRef, useState } from "react"
import { Button } from "@/shared/components/ui/button"
import { Card, CardContent } from "@/shared/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/shared/components/ui/dropdown-menu"
import { Input } from "@/shared/components/ui/input"
import { Label } from "@/shared/components/ui/label"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select"
import { Skeleton } from "@/shared/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/components/ui/table"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/shared/components/ui/tooltip"
import { useDebouncedCallback } from "@/shared/hooks/use-debounced-callback"
import { useIsLeavingPage } from "@/shared/hooks/use-is-leaving-page"
import { useIsMobile } from "@/shared/hooks/use-mobile"
import { formatNumber } from "@/shared/lib/format"
import { PAGE_SIZES } from "@/shared/lib/page-size"
import { cn } from "@/shared/lib/utils"

/* A tabela deriva largura e alinhamento dele (TAB-04, TAB-05). */
type AppColumnType =
  | "text"
  | "identifier"
  | "money"
  | "datetime"
  | "status"
  | "actions"

type AppColumnMeta = (
  | {
      type: "text"
      /* A coluna principal (nome, descrição) fica com a largura que sobra. */
      main?: boolean
    }
  | { type?: Exclude<AppColumnType, "text">; main?: never }
) & {
  /* Some na tela estreita, para o nome e as ações caberem sem rolar. O dado continua nos detalhes. */
  wideOnly?: boolean
}

type ColumnClassNames = { head: string; cell: string }

const noColumnClassNames: ColumnClassNames = { head: "", cell: "" }

/* Colunas de tamanho previsível encolhem ao conteúdo, e a coluna principal fica com o resto. */
const columnClassNamesByType: Record<AppColumnType, ColumnClassNames> = {
  text: noColumnClassNames,
  identifier: { head: "w-px", cell: "w-px" },
  money: { head: "w-px text-right", cell: "w-px text-right tabular-nums" },
  datetime: { head: "w-px", cell: "w-px tabular-nums" },
  status: { head: "w-px", cell: "w-px" },
  actions: { head: "w-px text-right", cell: "w-px text-right" },
}

function columnClassNames(meta: AppColumnMeta | undefined) {
  const { head, cell } = widthClassNames(meta)
  const narrow = meta?.wideOnly && "hidden @xl/main:table-cell"
  return { head: cn(head, narrow), cell: cn(cell, narrow) }
}

function widthClassNames(meta: AppColumnMeta | undefined) {
  if (!meta?.type) return noColumnClassNames
  /* O max-w-0 deixa a célula principal encolher abaixo do texto, para que um nome longo seja cortado. */
  if (meta.type === "text" && meta.main)
    return { head: "w-full", cell: "w-full min-w-32 max-w-0" }
  return columnClassNamesByType[meta.type]
}

export const { useAppTable, createAppColumnHelper, appFeatures } =
  createTableHook({
    features: tableFeatures({
      columnVisibilityFeature,
      rowPaginationFeature,
      rowSortingFeature,
      columnMeta: metaHelper<AppColumnMeta>(),
    }),
    manualSorting: true,
    manualPagination: true,
  })

export type AppTableInstance<TData extends RowData> = ReactTable<
  typeof appFeatures,
  TData
>

export type AppTableUrlParams<TSortField extends string> = {
  q?: string
  pagina: number
  porPagina: number
  ordenarPor?: TSortField
  ordem?: "asc" | "desc"
}

export type AppTableUrlChange<TSortField extends string> = (
  changes: Partial<AppTableUrlParams<TSortField>>,
  options: { replace: boolean }
) => void

export function bindAppTableToUrl<TSortField extends string>(
  params: AppTableUrlParams<TSortField>,
  onChange: AppTableUrlChange<TSortField>
) {
  const sorting: SortingState = params.ordenarPor
    ? [{ id: params.ordenarPor, desc: params.ordem === "desc" }]
    : []
  const pagination: PaginationState = {
    pageIndex: params.pagina - 1,
    pageSize: params.porPagina,
  }

  return {
    tableOptions: {
      state: { sorting, pagination },
      onSortingChange: (updater: Updater<SortingState>) => {
        const [next] = functionalUpdate(updater, sorting)
        onChange(
          {
            ordenarPor: next?.id as TSortField | undefined,
            ordem: next ? (next.desc ? "desc" : "asc") : undefined,
            pagina: 1,
          },
          { replace: false }
        )
      },
      onPaginationChange: (updater: Updater<PaginationState>) => {
        const next = functionalUpdate(updater, pagination)
        onChange(
          { pagina: next.pageIndex + 1, porPagina: next.pageSize },
          { replace: false }
        )
      },
    },
    search: {
      value: params.q ?? "",
      onChange: (term: string) =>
        onChange({ q: term, pagina: 1 }, { replace: true }),
    },
  }
}

type AppTableHeader<TData extends RowData, TValue> = Header<
  typeof appFeatures,
  TData,
  TValue
>

const tableEdgePaddingClassName =
  "**:data-[slot=table-cell]:first:pl-4 **:data-[slot=table-cell]:last:pr-4 **:data-[slot=table-head]:first:pl-4 **:data-[slot=table-head]:last:pr-4"

export function AppTableSortableHeader<TData extends RowData, TValue>({
  header,
  label,
}: {
  header: AppTableHeader<TData, TValue>
  label: string
}) {
  const direction = header.column.getIsSorted()
  const Icon =
    direction === "asc"
      ? ArrowUpIcon
      : direction === "desc"
        ? ArrowDownIcon
        : ArrowUpDownIcon

  return (
    <Button
      variant="ghost"
      size="sm"
      className="-ml-2 text-muted-foreground text-xs hover:text-foreground"
      onClick={() => header.column.toggleSorting()}
    >
      {label}
      <Icon className="text-muted-foreground" />
    </Button>
  )
}

/* Não é controle, então não recebe foco: o texto inteiro fica na página para leitores de tela (TAB-06). */
export function AppTableTruncatedText({ children }: { children: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [open, setOpen] = useState(false)

  return (
    <Tooltip
      open={open}
      onOpenChange={(next) => {
        const element = ref.current
        setOpen(next && !!element && element.scrollWidth > element.clientWidth)
      }}
    >
      <TooltipTrigger render={<span ref={ref} />} className="block truncate">
        {children}
      </TooltipTrigger>
      <TooltipContent>{children}</TooltipContent>
    </Tooltip>
  )
}

const SEARCH_DELAY_MS = 300

type SearchOptions = {
  label: string
  onChange: (term: string) => void
  value?: string
}

function useAppTableSearch({
  value = "",
  onChange,
}: Pick<SearchOptions, "value" | "onChange">) {
  const [term, setTerm] = useState(value)
  const [syncedValue, setSyncedValue] = useState(value)
  const [lastSentTerm, setLastSentTerm] = useState<string>()

  if (value !== syncedValue) {
    setSyncedValue(value)
    if (value !== lastSentTerm) {
      setTerm(value)
      setLastSentTerm(undefined)
    }
  }

  const isLeavingPage = useIsLeavingPage()
  const debouncedChange = useDebouncedCallback((next: string) => {
    if (isLeavingPage()) return
    setLastSentTerm(next)
    onChange(next)
  }, SEARCH_DELAY_MS)

  function changeTerm(next: string) {
    setTerm(next)
    debouncedChange(next)
  }

  return { term, changeTerm }
}

function AppTableSearch({ label, onChange, value }: SearchOptions) {
  const { term, changeTerm } = useAppTableSearch({ value, onChange })

  return (
    <>
      <Label htmlFor="app-table-search" className="sr-only">
        {label}
      </Label>
      <Input
        id="app-table-search"
        type="search"
        aria-label={label}
        placeholder={`${label}...`}
        value={term}
        className="max-w-sm bg-card"
        onChange={(event) => changeTerm(event.target.value)}
      />
    </>
  )
}

function AppTableColumnToggle<TData extends RowData>({
  table,
  columnLabels,
}: {
  table: AppTableInstance<TData>
  columnLabels: Record<string, string>
}) {
  const isMobile = useIsMobile()
  const hideable = table
    .getAllColumns()
    .filter(
      (column) =>
        typeof column.accessorFn !== "undefined" &&
        column.getCanHide() &&
        !(isMobile && column.columnDef.meta?.wideOnly)
    )

  if (hideable.length === 0) return null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
        <Columns3Icon />
        <span className="sr-only lg:not-sr-only">Colunas</span>
        <ChevronDownIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        {hideable.map((column) => (
          <DropdownMenuCheckboxItem
            key={column.id}
            checked={column.getIsVisible()}
            onCheckedChange={(value) => column.toggleVisibility(!!value)}
          >
            {columnLabels[column.id] ?? column.id}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function AppTablePagination<TData extends RowData>({
  table,
  itemName,
}: {
  table: AppTableInstance<TData>
  itemName: string
}) {
  const total = table.getRowCount()
  const pageCount = Math.max(table.getPageCount(), 1)
  const currentPage = table.state.pagination.pageIndex + 1

  return (
    <div className="flex items-center justify-between">
      <div className="hidden flex-1 text-muted-foreground text-sm lg:flex">
        Total de {itemName}: {formatNumber(total)}
      </div>
      <div className="flex w-full items-center gap-8 lg:w-fit">
        <div className="hidden items-center gap-2 lg:flex">
          <Label htmlFor="app-table-page-size" className="font-medium text-sm">
            Linhas por página
          </Label>
          <Select
            value={`${table.state.pagination.pageSize}`}
            onValueChange={(value) => table.setPageSize(Number(value))}
            items={PAGE_SIZES.map((size) => ({
              label: `${size}`,
              value: `${size}`,
            }))}
          >
            <SelectTrigger size="sm" className="w-20" id="app-table-page-size">
              <SelectValue placeholder={table.state.pagination.pageSize} />
            </SelectTrigger>
            <SelectContent side="top">
              <SelectGroup>
                {PAGE_SIZES.map((size) => (
                  <SelectItem key={size} value={`${size}`}>
                    {size}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
        <div className="flex w-fit items-center justify-center font-medium text-sm">
          Página {currentPage} de {pageCount}
        </div>
        <div className="ml-auto flex items-center gap-2 lg:ml-0">
          <Button
            variant="outline"
            className="hidden size-8 p-0 lg:flex"
            onClick={() => table.setPageIndex(0)}
            disabled={!table.getCanPreviousPage()}
          >
            <span className="sr-only">Ir para a primeira página</span>
            <ChevronsLeftIcon />
          </Button>
          <Button
            variant="outline"
            className="size-8"
            size="icon"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
          >
            <span className="sr-only">Ir para a página anterior</span>
            <ChevronLeftIcon />
          </Button>
          <Button
            variant="outline"
            className="size-8"
            size="icon"
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
          >
            <span className="sr-only">Ir para a próxima página</span>
            <ChevronRightIcon />
          </Button>
          <Button
            variant="outline"
            className="hidden size-8 lg:flex"
            size="icon"
            onClick={() => table.setPageIndex(pageCount - 1)}
            disabled={!table.getCanNextPage()}
          >
            <span className="sr-only">Ir para a última página</span>
            <ChevronsRightIcon />
          </Button>
        </div>
      </div>
    </div>
  )
}

function AppTablePanel({ children }: { children: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-4">{children}</CardContent>
    </Card>
  )
}

function skeletonIds(prefix: string, count: number) {
  return Array.from({ length: count }, (_, index) => `${prefix}-${index}`)
}

/* A primeira coluna é a principal (TAB-08); a busca e os filtros só para a tabela que os tem. */
export function AppTableSkeleton({
  rows,
  columns,
  search = false,
  filters = false,
}: {
  rows: number
  columns: number
  search?: boolean
  filters?: boolean
}) {
  const columnIds = skeletonIds("coluna", columns)

  return (
    <div aria-busy="true">
      <span className="sr-only">Carregando…</span>
      <AppTablePanel>
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-1 items-center gap-2">
            {search && <Skeleton className="h-9.5 w-full max-w-sm" />}
            {filters && <Skeleton className="h-9.5 w-24 shrink-0" />}
          </div>
          <Skeleton className="h-7 w-24" />
        </div>

        <div className="overflow-hidden rounded-lg border">
          <Table className={tableEdgePaddingClassName}>
            <TableHeader className="bg-muted">
              <TableRow>
                {columnIds.map((id, index) => (
                  <TableHead key={id} className={cn(index === 0 && "w-full")}>
                    <Skeleton className="h-4 w-20 bg-foreground/10" />
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {skeletonIds("linha", rows).map((rowId) => (
                <TableRow key={rowId} className="h-15">
                  {columnIds.map((columnId) => (
                    <TableCell key={columnId}>
                      <Skeleton className="h-5 w-full max-w-40" />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <div className="flex items-center justify-between">
          <Skeleton className="hidden h-5 w-48 lg:block" />
          <div className="ml-auto flex items-center gap-2 lg:ml-0">
            <Skeleton className="mr-6 h-5 w-24" />
            {skeletonIds("pagina", 4).map((id) => (
              <Skeleton key={id} className="size-8" />
            ))}
          </div>
        </div>
      </AppTablePanel>
    </div>
  )
}

export function AppTable<TData extends RowData>({
  table,
  columnLabels,
  emptyMessage,
  search,
  filters,
  pagination,
}: {
  table: AppTableInstance<TData>
  columnLabels: Record<string, string>
  /* Por que a lista está vazia e, quando há, a saída: um botão que limpa os filtros. */
  emptyMessage: React.ReactNode
  search?: SearchOptions
  /* Ao lado da busca, em geral um AppFilterPanel. */
  filters?: React.ReactNode
  pagination?: { itemName?: string }
}) {
  const rows = table.getRowModel().rows
  const columnCount = table.getVisibleLeafColumns().length

  return (
    <AppTablePanel>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {search && <AppTableSearch {...search} />}
          {filters}
        </div>
        <AppTableColumnToggle table={table} columnLabels={columnLabels} />
      </div>

      <div className="overflow-hidden rounded-lg border">
        <Table className={tableEdgePaddingClassName}>
          <TableHeader className="sticky top-0 z-10 bg-muted">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    colSpan={header.colSpan}
                    aria-sort={sortState(header)}
                    className={cn(
                      "text-muted-foreground text-xs",
                      columnClassNames(header.column.columnDef.meta).head
                    )}
                  >
                    {header.isPlaceholder ? null : (
                      <FlexRender header={header} />
                    )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {rows.length ? (
              rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((cell) => {
                    const meta = cell.column.columnDef.meta
                    return (
                      <TableCell
                        key={cell.id}
                        data-column-type={meta?.type}
                        className={columnClassNames(meta).cell || undefined}
                      >
                        <FlexRender cell={cell} />
                      </TableCell>
                    )
                  })}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columnCount} className="h-24 text-center">
                  {emptyMessage}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {pagination && (
        <AppTablePagination
          table={table}
          itemName={pagination.itemName ?? "linhas"}
        />
      )}
    </AppTablePanel>
  )
}

function sortState<TData extends RowData, TValue>(
  header: AppTableHeader<TData, TValue>
) {
  if (header.isPlaceholder || !header.column.getCanSort()) return undefined
  const direction = header.column.getIsSorted()
  if (direction === "asc") return "ascending"
  if (direction === "desc") return "descending"
  return "none"
}
