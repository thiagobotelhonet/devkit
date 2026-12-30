import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import {
  AppTable,
  AppTableTruncatedText,
  bindAppTableToUrl,
  createAppColumnHelper,
  useAppTable,
} from "@/shared/components/app-table"
import { TooltipProvider } from "@/shared/components/ui/tooltip"

type Row = { id: string; name: string }

const column = createAppColumnHelper<Row>()
const columns = column.columns([column.accessor("name", { header: "Nome" })])

function SearchableTable({
  value,
  onChange,
}: {
  value: string
  onChange: (term: string) => void
}) {
  const table = useAppTable({ data: [], columns })

  return (
    <AppTable
      table={table}
      columnLabels={{ name: "Nome" }}
      emptyMessage="Nada encontrado."
      search={{ label: "Buscar", value, onChange }}
    />
  )
}

function EmptyTable() {
  const table = useAppTable({ data: [], columns })

  return (
    <AppTable
      table={table}
      columnLabels={{ name: "Nome" }}
      emptyMessage={
        <>
          Nada com estes filtros.
          <button type="button">Limpar filtros</button>
        </>
      }
      filters={<button type="button">Filtros</button>}
    />
  )
}

it("mostra os filtros ao lado da busca e diz como sair da lista vazia", () => {
  render(<EmptyTable />)

  expect(screen.getByRole("button", { name: "Filtros" })).toBeVisible()
  expect(
    screen.getByRole("cell", { name: /Nada com estes filtros/ })
  ).toContainElement(screen.getByRole("button", { name: "Limpar filtros" }))
})

function searchBox() {
  return screen.getByLabelText<HTMLInputElement>("Buscar")
}

describe("busca da AppTable", () => {
  it("limpa o texto quando o filtro do endereço some por fora", () => {
    const { rerender } = render(
      <SearchableTable value="maria" onChange={() => {}} />
    )
    expect(searchBox().value).toBe("maria")

    rerender(<SearchableTable value="" onChange={() => {}} />)

    expect(searchBox().value).toBe("")
  })

  it("não apaga o que a pessoa ainda digita quando o endereço confirma a busca anterior", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const { rerender } = render(
      <SearchableTable value="" onChange={onChange} />
    )

    await user.type(searchBox(), "ma")
    await waitFor(() => expect(onChange).toHaveBeenCalledWith("ma"))

    await user.type(searchBox(), "r")
    rerender(<SearchableTable value="ma" onChange={onChange} />)

    expect(searchBox().value).toBe("mar")
  })

  it("volta a acompanhar o endereço quando ele repete uma busca já feita", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const { rerender } = render(
      <SearchableTable value="" onChange={onChange} />
    )

    await user.type(searchBox(), "ma")
    await waitFor(() => expect(onChange).toHaveBeenCalledWith("ma"))
    rerender(<SearchableTable value="ma" onChange={onChange} />)
    rerender(<SearchableTable value="" onChange={onChange} />)
    rerender(<SearchableTable value="ma" onChange={onChange} />)

    expect(searchBox().value).toBe("ma")
  })
})

describe("ordenação da AppTable", () => {
  type Person = { id: string; name: string; role: string }
  const personColumn = createAppColumnHelper<Person>()
  const personColumns = personColumn.columns([
    personColumn.accessor("name", { header: "Nome" }),
    personColumn.accessor("role", { header: "Cargo", enableSorting: false }),
  ])

  // biome-ignore lint/correctness/noComponentHookFactories: componente de teste, criado uma vez por suíte com as colunas dela.
  function SortedTable({ desc }: { desc?: boolean }) {
    const table = useAppTable({
      data: [],
      columns: personColumns,
      state: {
        sorting: desc === undefined ? [] : [{ id: "name", desc }],
      },
    })
    return (
      <AppTable
        table={table}
        columnLabels={{ name: "Nome", role: "Cargo" }}
        emptyMessage="Nada encontrado."
      />
    )
  }

  it("anuncia a ordem da coluna ordenada para leitor de tela", () => {
    const { rerender } = render(<SortedTable />)
    const name = () => screen.getByRole("columnheader", { name: "Nome" })
    const role = () => screen.getByRole("columnheader", { name: "Cargo" })

    expect(name()).toHaveAttribute("aria-sort", "none")
    expect(role()).not.toHaveAttribute("aria-sort")

    rerender(<SortedTable desc={false} />)
    expect(name()).toHaveAttribute("aria-sort", "ascending")

    rerender(<SortedTable desc />)
    expect(name()).toHaveAttribute("aria-sort", "descending")
  })
})

describe("bindAppTableToUrl", () => {
  const params = { q: "", pagina: 3, porPagina: 20, ordenarPor: "name" }

  it("entrega à tabela a página contada do zero e a ordenação", () => {
    const { tableOptions } = bindAppTableToUrl(params, () => {})

    expect(tableOptions.state).toEqual({
      pagination: { pageIndex: 2, pageSize: 20 },
      sorting: [{ id: "name", desc: false }],
    })
  })

  it("grava a página contada do um, criando entrada no histórico", () => {
    const onChange = vi.fn()
    const { tableOptions } = bindAppTableToUrl(params, onChange)

    tableOptions.onPaginationChange((current) => ({
      ...current,
      pageIndex: current.pageIndex + 1,
    }))

    expect(onChange).toHaveBeenCalledWith(
      { pagina: 4, porPagina: 20 },
      { replace: false }
    )
  })

  it("trocar a ordenação volta para a primeira página", () => {
    const onChange = vi.fn()
    const { tableOptions } = bindAppTableToUrl(params, onChange)

    tableOptions.onSortingChange([{ id: "name", desc: true }])

    expect(onChange).toHaveBeenCalledWith(
      { ordenarPor: "name", ordem: "desc", pagina: 1 },
      { replace: false }
    )
  })

  it("a busca volta para a primeira página sem criar entrada no histórico", () => {
    const onChange = vi.fn()
    const { search } = bindAppTableToUrl(params, onChange)

    search.onChange("maria")

    expect(onChange).toHaveBeenCalledWith(
      { q: "maria", pagina: 1 },
      { replace: true }
    )
  })
})

describe("tipo do dado na AppTable", () => {
  type TypedRow = { id: string; name: string; code: string; note: string }
  const typedColumn = createAppColumnHelper<TypedRow>()
  const typedColumns = typedColumn.columns([
    typedColumn.accessor("name", {
      header: "Nome",
      meta: { type: "text", main: true },
    }),
    typedColumn.accessor("code", {
      header: "Código",
      meta: { type: "identifier" },
    }),
    typedColumn.accessor("note", { header: "Observação" }),
    typedColumn.display({
      id: "actions",
      header: "Ações",
      meta: { type: "actions" },
      cell: () => "…",
    }),
  ])

  // biome-ignore lint/correctness/noComponentHookFactories: componente de teste, criado uma vez por suíte com as colunas dela.
  function TypedTable() {
    const table = useAppTable({
      data: [{ id: "1", name: "LojaSul", code: "PED-1", note: "-" }],
      columns: typedColumns,
    })
    return <AppTable table={table} columnLabels={{}} emptyMessage="Nada." />
  }

  it("dá à coluna principal a largura que sobra, cortando o texto", () => {
    render(<TypedTable />)

    expect(screen.getByRole("columnheader", { name: "Nome" })).toHaveClass(
      "w-full"
    )
    const cell = screen.getByRole("cell", { name: "LojaSul" })
    expect(cell).toHaveClass("w-full", "max-w-0")
    expect(cell).toHaveAttribute("data-column-type", "text")
  })

  it("encolhe a coluna de tamanho previsível e alinha as ações à direita", () => {
    render(<TypedTable />)

    expect(screen.getByRole("cell", { name: "PED-1" })).toHaveClass("w-px")
    expect(screen.getByRole("columnheader", { name: "Ações" })).toHaveClass(
      "w-px",
      "text-right"
    )
  })

  it("esconde na tela estreita só a coluna que pede", () => {
    const wideColumns = typedColumn.columns([
      typedColumn.accessor("name", { header: "Nome" }),
      typedColumn.accessor("code", {
        header: "Código",
        meta: { type: "identifier", wideOnly: true },
      }),
    ])
    // biome-ignore lint/correctness/noComponentHookFactories: componente de teste, criado uma vez neste teste.
    function WideTable() {
      const table = useAppTable({
        data: [{ id: "1", name: "LojaSul", code: "PED-1", note: "-" }],
        columns: wideColumns,
      })
      return <AppTable table={table} columnLabels={{}} emptyMessage="Nada." />
    }
    render(<WideTable />)

    for (const hidden of [
      screen.getByRole("columnheader", { name: "Código" }),
      screen.getByRole("cell", { name: "PED-1" }),
    ])
      expect(hidden).toHaveClass("hidden", "@xl/main:table-cell", "w-px")
    expect(screen.getByRole("cell", { name: "LojaSul" })).not.toHaveClass(
      "hidden"
    )
  })

  it("deixa a coluna sem tipo como antes", () => {
    render(<TypedTable />)

    const cell = screen.getByRole("cell", { name: "-" })
    expect(cell).not.toHaveAttribute("data-column-type")
    for (const name of ["w-px", "w-full", "text-right"])
      expect(cell).not.toHaveClass(name)
  })
})

describe("AppTableTruncatedText", () => {
  const longName =
    "Maria Aparecida dos Santos Albuquerque de Vasconcelos e Silva"

  function renderText(scrollWidth: number, clientWidth: number) {
    render(
      <TooltipProvider>
        <AppTableTruncatedText>{longName}</AppTableTruncatedText>
      </TooltipProvider>
    )
    const text = screen.getByText(longName)
    Object.defineProperty(text, "scrollWidth", { value: scrollWidth })
    Object.defineProperty(text, "clientWidth", { value: clientWidth })
    return text
  }

  it("mostra o texto inteiro no balão só quando ele não coube", async () => {
    const text = renderText(600, 200)

    expect(text).toHaveClass("block", "truncate")
    await userEvent.hover(text)

    expect(await screen.findAllByText(longName)).toHaveLength(2)
  })

  it("não abre o balão quando o texto coube e não entra na ordem de Tab", async () => {
    const text = renderText(200, 200)

    await userEvent.hover(text)
    await userEvent.tab()

    expect(screen.getAllByText(longName)).toHaveLength(1)
    expect(text).not.toHaveFocus()
  })
})
