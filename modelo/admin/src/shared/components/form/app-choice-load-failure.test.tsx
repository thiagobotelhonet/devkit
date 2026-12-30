import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NetworkError, TimeoutError } from "ky"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { api } from "@/shared/api/client"
import { Input } from "@/shared/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select"
import {
  AppChoiceLoadFailure,
  AppSelectStatus,
  type ChoiceQueryResult,
} from "./app-choice-load-failure"

const address = "http://api.teste/cadastros/itens?page=1&pageSize=50"

function networkFailure() {
  return new NetworkError(new Request(address))
}

/* A resposta de erro da API, para o caminho em que ela manda a mensagem. */
async function apiRefusal(status: number, body: Record<string, unknown> = {}) {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify({ status, ...body }), {
          status,
          headers: { "content-type": "application/problem+json" },
        })
    )
  )
  const error = await api
    .post("escolhas")
    .json()
    .catch((failure: unknown) => failure)
  vi.unstubAllGlobals()
  return error
}

/* O retrato da consulta que as peças leem, no mínimo que elas usam. */
function queryResult({
  isPending = false,
  isError = false,
  isFetching = false,
  error = null as unknown,
  refetch = vi.fn() as () => unknown,
}: Partial<ChoiceQueryResult>): ChoiceQueryResult {
  return { isPending, isError, isFetching, error, refetch }
}

function failed(over: Partial<ChoiceQueryResult> = {}) {
  return queryResult({ isError: true, error: networkFailure(), ...over })
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe("AppChoiceLoadFailure", () => {
  it("mostra a frase da falha e o botão de tentar de novo", () => {
    render(<AppChoiceLoadFailure state={failed()} />)

    expect(
      screen.getByText(
        "Não foi possível conectar ao servidor. Verifique sua conexão."
      )
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Tentar de novo" })
    ).toBeInTheDocument()
  })

  it("não mostra endereço, método nem texto da biblioteca", () => {
    render(<AppChoiceLoadFailure state={failed()} />)

    expect(screen.queryByText(/api\.teste/)).toBeNull()
    expect(screen.queryByText(/pageSize/)).toBeNull()
    expect(screen.queryByText(/network error/i)).toBeNull()
  })

  it("o prazo estourado diz o mesmo que a rede caída", () => {
    render(
      <AppChoiceLoadFailure
        state={failed({ error: new TimeoutError(new Request(address)) })}
      />
    )

    expect(
      screen.getByText(
        "Não foi possível conectar ao servidor. Verifique sua conexão."
      )
    ).toBeInTheDocument()
  })

  it("anuncia a falha para quem usa leitor de tela", () => {
    render(<AppChoiceLoadFailure state={failed()} />)

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Não foi possível conectar ao servidor. Verifique sua conexão."
    )
  })

  it("o botão é o primeiro ponto de parada do teclado e aciona a consulta", async () => {
    const user = userEvent.setup()
    const refetch = vi.fn()
    render(<AppChoiceLoadFailure state={failed({ refetch })} />)

    await user.tab()

    expect(screen.getByRole("button", { name: "Tentar de novo" })).toHaveFocus()

    await user.keyboard("{Enter}")

    expect(refetch).toHaveBeenCalledTimes(1)
  })

  // Sem isto o foco cai no body quando o botão se desliga ou o bloco sai da
  // tela, e a lista reaberta não se opera pelo teclado.
  it("devolve o foco ao campo depois de pedir a lista de novo", async () => {
    const user = userEvent.setup()
    render(
      <>
        <Input id="cidade" aria-label="Cidade" />
        <AppChoiceLoadFailure state={failed()} fieldId="cidade" />
      </>
    )

    await user.click(screen.getByRole("button", { name: "Tentar de novo" }))

    expect(screen.getByRole("textbox", { name: "Cidade" })).toHaveFocus()
  })

  it("o botão não envia o formulário em volta", async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault())
    render(
      <form onSubmit={onSubmit}>
        <AppChoiceLoadFailure state={failed()} />
      </form>
    )

    await user.click(screen.getByRole("button", { name: "Tentar de novo" }))

    expect(onSubmit).not.toHaveBeenCalled()
  })

  // Sem isto, clicar não muda nada na tela e o clique parece não ter efeito.
  it("mostra que a nova tentativa está em curso, e não aceita duas", async () => {
    const user = userEvent.setup()
    const refetch = vi.fn()
    render(
      <AppChoiceLoadFailure state={failed({ isFetching: true, refetch })} />
    )
    const button = screen.getByRole("button", { name: "Tentar de novo" })

    expect(button).toBeDisabled()

    await user.click(button)

    expect(refetch).not.toHaveBeenCalled()
  })

  it("segue oferecendo a nova tentativa depois de a segunda falhar", async () => {
    const user = userEvent.setup()
    const refetch = vi.fn()
    render(<AppChoiceLoadFailure state={failed({ refetch })} />)
    const button = screen.getByRole("button", { name: "Tentar de novo" })

    await user.click(button)
    await user.click(button)

    expect(refetch).toHaveBeenCalledTimes(2)
    expect(button).toBeInTheDocument()
  })

  it("mostra a mensagem da API quando ela manda uma (API-07)", async () => {
    const error = await apiRefusal(409, { detail: "Item inativo." })

    render(<AppChoiceLoadFailure state={failed({ error })} />)

    expect(screen.getByText("Item inativo.")).toBeInTheDocument()
  })

  it("na recusa por permissão não oferece tentar de novo", async () => {
    const error = await apiRefusal(403)

    render(<AppChoiceLoadFailure state={failed({ error })} />)

    expect(
      screen.getByText("Você não tem acesso a esta ação.")
    ).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Tentar de novo" })).toBeNull()
  })
})

describe("AppSelectStatus", () => {
  const texts = {
    loadingText: "Carregando regiões...",
    emptyText: "Nenhuma região encontrada",
    itemCount: 0,
  }

  it("não desenha nada quando a lista tem itens", () => {
    render(<AppSelectStatus state={queryResult({})} {...texts} itemCount={3} />)

    expect(screen.queryByText("Nenhuma região encontrada")).toBeNull()
  })

  it("diz que está carregando enquanto a consulta não chega", () => {
    render(
      <AppSelectStatus state={queryResult({ isPending: true })} {...texts} />
    )

    expect(screen.getByText("Carregando regiões...")).toBeInTheDocument()
  })

  it("mostra o texto de lista vazia quando a consulta volta sem nada", () => {
    render(<AppSelectStatus state={queryResult({})} {...texts} />)

    expect(screen.getByText("Nenhuma região encontrada")).toBeInTheDocument()
  })

  it("não afirma que a lista está vazia quando a consulta falhou", () => {
    render(<AppSelectStatus state={failed()} {...texts} />)

    expect(screen.queryByText("Nenhuma região encontrada")).toBeNull()
    expect(screen.getByText("A lista não carregou.")).toBeInTheDocument()
  })

  // A falha ganha da contagem: um filtro cuja lista já tem opção que não vem da
  // API ("Todos os autores") precisa avisar do mesmo jeito.
  it("avisa da falha mesmo com itens que não vêm da lista", () => {
    render(<AppSelectStatus state={failed()} {...texts} itemCount={2} />)

    expect(screen.getByText("A lista não carregou.")).toBeInTheDocument()
  })

  // Com opções na tela e sem falha, uma busca em segundo
  // plano não pode escrever "Carregando…" por cima delas.
  it("não diz que está carregando por cima das opções que já estão na tela", () => {
    render(
      <AppSelectStatus
        state={queryResult({ isFetching: true })}
        {...texts}
        itemCount={3}
      />
    )

    expect(screen.queryByText("Carregando regiões...")).toBeNull()
  })

  // Durante a nova tentativa, dizer que a lista não carregou
  // faz parecer que o botão não fez nada.
  it("enquanto a lista é buscada de novo, o painel diz que está carregando", () => {
    render(<AppSelectStatus state={failed({ isFetching: true })} {...texts} />)

    expect(screen.getByText("Carregando regiões...")).toBeInTheDocument()
    expect(screen.queryByText("A lista não carregou.")).toBeNull()
  })

  it("não oferece nenhuma opção para escolher quando a lista falhou", () => {
    render(<AppSelectStatus state={failed()} {...texts} />)

    expect(screen.queryAllByRole("option")).toHaveLength(0)
  })

  // CMP-12: o Select não tem slot de lista vazia, e a CMP-01 proíbe criar um.
  // A falha entra como conteúdo do painel, fora de SelectItem, e o que se prova
  // aqui é que isso não oferece escolha nem quebra o teclado.
  it("dentro de um Select, a falha não vira opção escolhível", async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()
    render(
      <Select onValueChange={onValueChange}>
        <SelectTrigger aria-label="Cidade">
          <SelectValue placeholder="Selecione a cidade" />
        </SelectTrigger>
        <SelectContent>
          <AppSelectStatus
            state={failed()}
            loadingText="Carregando cidades..."
            emptyText="Nenhuma cidade encontrada"
            itemCount={0}
          />
        </SelectContent>
      </Select>
    )

    await user.click(screen.getByRole("combobox", { name: "Cidade" }))

    expect(await screen.findByText("A lista não carregou.")).toBeInTheDocument()
    expect(screen.queryAllByRole("option")).toHaveLength(0)

    await user.keyboard("{ArrowDown}{Enter}")

    expect(onValueChange).not.toHaveBeenCalled()
    expect(screen.getByRole("combobox", { name: "Cidade" })).toHaveTextContent(
      "Selecione a cidade"
    )
  })

  it("com a lista falhada, o valor já escolhido continua visível", async () => {
    const user = userEvent.setup()
    render(
      <Select value="sp" items={[{ value: "sp", label: "São Paulo" }]}>
        <SelectTrigger aria-label="Cidade">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <AppSelectStatus
            state={failed()}
            loadingText="Carregando cidades..."
            emptyText="Nenhuma cidade encontrada"
            itemCount={1}
          />
          <SelectItem value="sp">São Paulo</SelectItem>
        </SelectContent>
      </Select>
    )

    await user.click(screen.getByRole("combobox", { name: "Cidade" }))

    expect(screen.getByRole("combobox", { name: "Cidade" })).toHaveTextContent(
      "São Paulo"
    )
  })
})
