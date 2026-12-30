import {
  infiniteQueryOptions,
  QueryClientProvider,
} from "@tanstack/react-query"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NetworkError } from "ky"
import { describe, expect, it, vi } from "vitest"
import { api } from "@/shared/api/client"
import { Label } from "@/shared/components/ui/label"
import { createTestQueryClient } from "@/shared/testing/test-query-client"
import { mockVirtualListLayout } from "@/shared/testing/virtual-list-layout"
import { AppInfiniteCombobox } from "./app-infinite-combobox"

const address = "http://api.teste/produtos?page=1&pageSize=50"

function networkFailure() {
  return new NetworkError(new Request(address))
}

/** A recusa da API, com a mensagem dela no corpo, como o API-07 espera. */
async function apiRefusal(detail: string) {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify({ status: 401, detail }), {
          status: 401,
          headers: { "content-type": "application/problem+json" },
        })
    )
  )
  const error = await api
    .post("escolhas")
    .json()
    .catch((failure: unknown) => failure)
  vi.unstubAllGlobals()
  return error as Error
}

mockVirtualListLayout()

type Item = { id: string; name: string }

const register: Item[] = Array.from({ length: 70 }, (_, index) => ({
  id: `i-${index + 1}`,
  name: `Item ${String(index + 1).padStart(2, "0")}`,
}))

const pageSize = 20

function renderCombobox(
  value: Item | null = null,
  failure?: Error,
  showClear?: boolean,
  /** Páginas que falham; as outras respondem. Para a falha de página seguinte. */
  failingPages?: number[]
) {
  const asked: { search: string; page: number }[] = []
  const onValueChange = vi.fn()
  // A falha para de acontecer quando o teste chama `stopFailing`, que é como se
  // prova que a nova tentativa carrega a lista.
  let failing = failure
  const stopFailing = () => {
    failing = undefined
  }
  // Falha só nas buscas que casam, deixando a busca vazia carregar bem.
  let failingSearch: RegExp | undefined
  const failFrom = (pattern: RegExp) => {
    failingSearch = pattern
  }

  function choicesQueryOptions(search: string) {
    return infiniteQueryOptions({
      queryKey: ["items", search],
      queryFn: async ({ pageParam }) => {
        asked.push({ search, page: pageParam })
        if (failingPages?.includes(pageParam)) {
          throw new Error("página indisponível")
        }
        if (failingSearch) {
          if (failingSearch.test(search)) throw new TypeError("Failed to fetch")
        } else if (failing) {
          throw failing
        }
        const found = register.filter((item) =>
          item.name.toLowerCase().includes(search.toLowerCase())
        )
        const start = (pageParam - 1) * pageSize
        return {
          items: found.slice(start, start + pageSize),
          total: found.length,
        }
      },
      initialPageParam: 1,
      getNextPageParam: (lastPage, pages) =>
        pages.length * pageSize < lastPage.total ? pages.length + 1 : undefined,
      select: (data) => data.pages.flatMap((page) => page.items),
    })
  }

  const queryClient = createTestQueryClient()

  render(
    <QueryClientProvider client={queryClient}>
      <Label htmlFor="item">Item</Label>
      <AppInfiniteCombobox
        id="item"
        value={value}
        onValueChange={onValueChange}
        choicesQueryOptions={choicesQueryOptions}
        itemKey={(item) => item.id}
        itemLabel={(item) => item.name}
        placeholder="Busque o item"
        emptyText="Nenhum item encontrado."
        showClear={showClear}
      />
    </QueryClientProvider>
  )

  return { asked, onValueChange, stopFailing, failFrom }
}

describe("AppInfiniteCombobox", () => {
  it("só busca quando a lista abre", async () => {
    const user = userEvent.setup()
    const { asked } = renderCombobox()

    expect(asked).toHaveLength(0)

    await user.click(screen.getByRole("combobox", { name: "Item" }))

    expect(
      await screen.findByRole("option", { name: "Item 01" })
    ).toBeInTheDocument()
    expect(asked[0]).toEqual({ search: "", page: 1 })
  })

  it("pede a próxima página quando a rolagem chega perto do fim", async () => {
    const user = userEvent.setup()
    const { asked } = renderCombobox()

    await user.click(screen.getByRole("combobox", { name: "Item" }))
    await screen.findByRole("option", { name: "Item 01" })
    // Nove linhas cabem na tela: a segunda página chega antes de a primeira acabar.
    await waitFor(() => expect(asked).toHaveLength(2))

    // O user-event não rola: a lista recebe o evento à mão.
    const list = screen.getByRole("listbox")
    list.scrollTop = 32 * 35
    fireEvent.scroll(list)

    await waitFor(() => expect(asked).toHaveLength(3))
    expect(asked[2]).toEqual({ search: "", page: 3 })
  })

  it("leva o texto digitado ao servidor, sem filtrar por conta própria", async () => {
    const user = userEvent.setup()
    const { asked } = renderCombobox()

    await user.type(screen.getByRole("combobox", { name: "Item" }), "Item 7")

    expect(
      await screen.findByRole("option", { name: "Item 70" })
    ).toBeInTheDocument()
    expect(asked.at(-1)).toEqual({ search: "Item 7", page: 1 })
    expect(screen.getAllByRole("option")).toHaveLength(1)
  })

  it("devolve o item escolhido inteiro", async () => {
    const user = userEvent.setup()
    const { onValueChange } = renderCombobox()

    await user.click(screen.getByRole("combobox", { name: "Item" }))
    await user.click(await screen.findByRole("option", { name: "Item 03" }))

    expect(onValueChange).toHaveBeenCalledWith(register[2])
  })

  it("mostra o item escolhido mesmo fora da página carregada", () => {
    renderCombobox(register[64])

    expect(screen.getByRole("combobox", { name: "Item" })).toHaveValue(
      "Item 65"
    )
  })

  // Um filtro em que vazio quer dizer "todos" volta a "todos" esvaziando a
  // escolha.
  it("com showClear, o botão de limpar esvazia a escolha", async () => {
    const user = userEvent.setup()
    const { onValueChange } = renderCombobox(register[2], undefined, true)

    await user.click(screen.getByRole("button", { name: "Limpar" }))

    expect(onValueChange).toHaveBeenCalledWith(null)
  })

  it("anuncia o botão de mostrar a lista", () => {
    renderCombobox(register[2])

    expect(
      screen.getByRole("button", { name: "Mostrar ou ocultar opções" })
    ).toBeInTheDocument()
  })

  it("sem showClear, não há botão de limpar", () => {
    renderCombobox(register[2])

    expect(document.querySelector('[data-slot="combobox-clear"]')).toBeNull()
  })

  it("diz o motivo que a API deu quando a busca falha", async () => {
    const user = userEvent.setup()
    renderCombobox(null, await apiRefusal("Sua sessão expirou."))

    await user.click(screen.getByRole("combobox", { name: "Item" }))

    expect(await screen.findByText("Sua sessão expirou.")).toBeInTheDocument()
  })

  it("não mostra o endereço da chamada quando a rede falha", async () => {
    const user = userEvent.setup()
    renderCombobox(null, networkFailure())

    await user.click(screen.getByRole("combobox", { name: "Item" }))

    expect(
      await screen.findByText(
        "Não foi possível conectar ao servidor. Verifique sua conexão."
      )
    ).toBeInTheDocument()
    expect(screen.queryByText(/api\.teste/)).toBeNull()
  })

  it("oferece tentar de novo quando a lista falha", async () => {
    const user = userEvent.setup()
    renderCombobox(null, networkFailure())

    await user.click(screen.getByRole("combobox", { name: "Item" }))

    expect(
      await screen.findByRole("button", { name: "Tentar de novo" })
    ).toBeInTheDocument()
  })

  // O painel fechou no clique, e a biblioteca esvazia a caixa de um campo
  // fechado: a nova tentativa carrega a lista como a caixa a mostra, inteira.
  it("a nova tentativa carrega a lista, e ela abre sem filtro preso", async () => {
    const user = userEvent.setup()
    const { asked, stopFailing } = renderCombobox(null, networkFailure())
    // O campo sai da árvore de acessibilidade com a lista aberta, então a
    // referência é tomada antes, como no teste da busca digitada.
    const field = screen.getByRole("combobox", { name: "Item" })

    await user.type(field, "Item 03")
    // Espera o texto digitado chegar à consulta, que só acontece depois da
    // pausa de digitação, e a busca nova falhar por sua vez.
    await waitFor(() => {
      expect(asked.at(-1)?.search).toBe("Item 03")
    })
    await screen.findByRole("button", { name: "Tentar de novo" })
    const asksBefore = asked.length

    stopFailing()
    // O painel continua fechado de propósito: reabri-lo poria o aviso fora de
    // um listbox aberto, e ele sairia da árvore de acessibilidade.
    await user.click(screen.getByRole("button", { name: "Tentar de novo" }))
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull())

    await user.click(field)

    expect(
      await screen.findByRole("option", { name: "Item 01" })
    ).toBeInTheDocument()
    expect(asked.slice(asksBefore)).toContainEqual({ search: "", page: 1 })
    expect(field).toHaveValue("")
  })

  // Com a busca vazia já carregada, fechar a lista troca a
  // chave para uma consulta que deu certo. Lido da consulta da vez, o aviso
  // sumiria no próprio clique em "Tentar de novo", que fecha o painel.
  it("o aviso não some quando a lista fecha com a busca vazia já carregada", async () => {
    const user = userEvent.setup()
    const { failFrom, asked } = renderCombobox()
    const field = screen.getByRole("combobox", { name: "Item" })

    // A busca vazia carrega bem.
    await user.click(field)
    await screen.findByRole("option", { name: "Item 01" })

    failFrom(/Item 03/)
    await user.type(field, "Item 03")
    await waitFor(() => expect(asked.at(-1)?.search).toBe("Item 03"))
    const button = await screen.findByRole(
      "button",
      { name: "Tentar de novo" },
      { timeout: 3000 }
    )

    // Fechar a lista não pode levar o aviso embora.
    await user.keyboard("{Escape}")

    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBe(button)
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Não foi possível conectar ao servidor. Verifique sua conexão."
    )
  })

  it("a nova tentativa funciona mesmo com a busca vazia já carregada", async () => {
    const user = userEvent.setup()
    const { failFrom } = renderCombobox()
    const field = screen.getByRole("combobox", { name: "Item" })

    await user.click(field)
    await screen.findByRole("option", { name: "Item 01" })

    failFrom(/Item 03/)
    await user.type(field, "Item 03")
    await screen.findByRole(
      "button",
      { name: "Tentar de novo" },
      { timeout: 3000 }
    )

    // A rede volta e a pessoa clica no botão, que fica fora do painel.
    failFrom(/jamais/)
    await user.click(screen.getByRole("button", { name: "Tentar de novo" }))
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull())

    await user.click(field)

    expect(
      await screen.findByRole("option", { name: "Item 01" })
    ).toBeInTheDocument()
    expect(screen.queryByRole("alert")).toBeNull()
  })

  // O aviso não pode ficar preso ao lado de
  // uma lista que voltou a funcionar, mesmo que com outro termo.
  it("o aviso sai quando a lista reabre carregada pela busca vazia", async () => {
    const user = userEvent.setup()
    const { failFrom } = renderCombobox()
    const field = screen.getByRole("combobox", { name: "Item" })

    await user.click(field)
    await screen.findByRole("option", { name: "Item 01" })

    failFrom(/Item 03/)
    await user.type(field, "Item 03")
    await screen.findByRole(
      "button",
      { name: "Tentar de novo" },
      { timeout: 3000 }
    )

    // Fecha e reabre pelo campo: a busca vazia volta do cache e funciona.
    await user.keyboard("{Escape}")
    expect(screen.queryByRole("alert")).not.toBeNull()
    await user.click(field)

    expect(
      await screen.findByRole("option", { name: "Item 01" })
    ).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull())
    expect(screen.queryByRole("button", { name: "Tentar de novo" })).toBeNull()
  })

  // Fechar sem tentar de novo não pode deixar um filtro que
  // ninguém vê, pronto para encolher a lista na próxima abertura.
  it("fechar sem tentar de novo não deixa filtro preso", async () => {
    const user = userEvent.setup()
    const { asked, stopFailing } = renderCombobox(null, networkFailure())
    const field = screen.getByRole("combobox", { name: "Item" })

    await user.type(field, "Item 03")
    await waitFor(() => expect(asked.at(-1)?.search).toBe("Item 03"))
    await user.keyboard("{Escape}")
    stopFailing()

    await user.click(field)

    expect(
      await screen.findByRole("option", { name: "Item 01" })
    ).toBeInTheDocument()
    expect(asked.at(-1)?.search).toBe("")
  })

  it("a nova tentativa não limpa o item já escolhido", async () => {
    const user = userEvent.setup()
    const { onValueChange, stopFailing } = renderCombobox(
      register[2],
      networkFailure()
    )
    const field = screen.getByRole("combobox", { name: "Item" })

    await user.click(field)
    await screen.findByRole("button", { name: "Tentar de novo" })

    stopFailing()
    await user.click(screen.getByRole("button", { name: "Tentar de novo" }))
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull())

    await user.click(field)

    await screen.findByRole("option", { name: "Item 01" })
    expect(onValueChange).not.toHaveBeenCalled()
    expect(field).toHaveValue("Item 03")
  })

  // A nova tentativa não pode reabrir o painel. Com um
  // listbox aberto, o Base UI marca o que está fora com `aria-hidden`, e o
  // aviso, com o botão dentro dele, sai da árvore de acessibilidade: a segunda
  // falha não seria anunciada e o botão ficaria fora de alcance.
  it("depois de uma nova tentativa que falha, o aviso segue alcançável", async () => {
    const user = userEvent.setup()
    renderCombobox(null, networkFailure())
    const field = screen.getByRole("combobox", { name: "Item" })

    await user.click(field)
    await screen.findByRole("button", { name: "Tentar de novo" })

    // A segunda tentativa falha de novo.
    await user.click(screen.getByRole("button", { name: "Tentar de novo" }))

    // `getByRole` respeita `aria-hidden`: se o painel tivesse reaberto, o
    // aviso e o botão não seriam encontrados aqui.
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Tentar de novo" })
      ).toBeInTheDocument()
    })
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Não foi possível conectar ao servidor"
    )
    expect(screen.queryByRole("listbox")).toBeNull()
  })

  it("falha da página seguinte não apaga as opções já carregadas", async () => {
    const user = userEvent.setup()
    renderCombobox(null, undefined, undefined, [2])

    await user.click(screen.getByRole("combobox", { name: "Item" }))
    expect(
      await screen.findByRole("option", { name: "Item 01" })
    ).toBeInTheDocument()

    const list = document.querySelector('[data-slot="combobox-list"]')
    if (list) fireEvent.scroll(list, { target: { scrollTop: 320 } })

    await waitFor(() => {
      expect(
        screen.getByRole("option", { name: "Item 01" })
      ).toBeInTheDocument()
    })
    expect(screen.queryByRole("button", { name: "Tentar de novo" })).toBeNull()
  })
})
