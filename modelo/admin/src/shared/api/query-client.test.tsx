import {
  focusManager,
  keepPreviousData,
  type MutationOptions,
  onlineManager,
  type QueryClient,
  QueryClientProvider,
  QueryObserver,
  useQuery,
} from "@tanstack/react-query"
import { renderHook, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  createQueryClient,
  syncOnlineStateOnPageShow,
} from "@/shared/api/query-client"
import { createTestQueryClient } from "@/shared/testing/test-query-client"

// Sem rede, a consulta sem dado falha na hora, a consulta com dado espera a
// rede sem erro e a gravação nunca espera (API-12, DB-WEB-15).
describe("o modo de rede do cliente de consultas", () => {
  const itemsKey = ["itens-teste"]
  const offlineError = () => new TypeError("Failed to fetch")

  /** Lê com rede; sem rede, falha como o fetch do navegador. */
  function reader(value: unknown = ["Item A"]) {
    return vi.fn(async () => {
      if (!onlineManager.isOnline()) throw offlineError()
      return value
    })
  }

  function failing() {
    return vi.fn(async (): Promise<unknown> => {
      throw offlineError()
    })
  }

  function observe(
    queryClient: QueryClient,
    options: {
      queryFn: () => Promise<unknown>
      queryKey?: unknown[]
      retry?: number
      refetchInterval?: number
    }
  ) {
    const observer = new QueryObserver(queryClient, {
      queryKey: itemsKey,
      retryDelay: 0,
      ...options,
    })
    const unsubscribe = observer.subscribe(() => {})
    return { observer, unsubscribe }
  }

  // Nenhuma chamada real: a volta da rede retoma buscas pausadas, e uma que
  // tivesse ficado de outro teste iria à rede de verdade.
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw offlineError()
      })
    )
  })

  afterEach(() => {
    onlineManager.setOnline(true)
    vi.useRealTimers()
  })

  it("consulta sem dado e sem modo declarado sai mesmo sem rede", () => {
    const queryClient = createQueryClient()

    const options = queryClient.defaultQueryOptions({ queryKey: itemsKey })

    expect(options.networkMode).toBe("always")
    expect(options.refetchOnReconnect).toBe(true)
  })

  it("consulta com dado guardado espera a rede", () => {
    const queryClient = createQueryClient()
    queryClient.setQueryData(itemsKey, ["Item A"])

    const options = queryClient.defaultQueryOptions({ queryKey: itemsKey })

    expect(options.networkMode).toBe("online")
    expect(options.retry).toBe(queryClient.getDefaultOptions().queries?.retry)
  })

  it("consulta que declara o modo fica com ele", () => {
    const queryClient = createQueryClient()

    const options = queryClient.defaultQueryOptions({
      queryKey: itemsKey,
      networkMode: "offlineFirst",
    })

    expect(options.networkMode).toBe("offlineFirst")
  })

  it("opções já escolhidas são recalculadas, sem embrulhar de novo", async () => {
    const queryClient = createQueryClient()
    const first = queryClient.defaultQueryOptions({ queryKey: itemsKey })
    queryClient.setQueryData(itemsKey, ["Item A"])

    const again = queryClient.defaultQueryOptions(first)

    expect(again.networkMode).toBe("online")
    expect(again.retry).toBe(queryClient.getDefaultOptions().queries?.retry)

    await queryClient.resetQueries({ queryKey: itemsKey })
    const back = queryClient.defaultQueryOptions(again)

    expect(back.networkMode).toBe("always")
    expect(typeof back.retry).toBe("function")
  })

  it("sem rede, a consulta sem dado falha sem nova tentativa", async () => {
    const queryClient = createQueryClient()
    onlineManager.setOnline(false)
    const queryFn = reader()

    const { observer, unsubscribe } = observe(queryClient, { queryFn })

    await vi.waitFor(() =>
      expect(observer.getCurrentResult().isError).toBe(true)
    )
    expect(observer.getCurrentResult().fetchStatus).toBe("idle")
    expect(queryFn).toHaveBeenCalledTimes(1)
    unsubscribe()
  })

  it("com rede, a consulta sem dado tenta mais uma vez (a nova tentativa do app)", async () => {
    const queryClient = createQueryClient()
    const queryFn = failing()

    const { observer, unsubscribe } = observe(queryClient, { queryFn })

    await vi.waitFor(() =>
      expect(observer.getCurrentResult().isError).toBe(true)
    )
    expect(queryFn).toHaveBeenCalledTimes(2)
    unsubscribe()
  })

  it("sem nova tentativa nos padrões, não tenta de novo nem com rede", async () => {
    const queryClient = createTestQueryClient()
    const queryFn = failing()

    const { observer, unsubscribe } = observe(queryClient, { queryFn })

    await vi.waitFor(() =>
      expect(observer.getCurrentResult().isError).toBe(true)
    )
    expect(queryFn).toHaveBeenCalledTimes(1)
    unsubscribe()
  })

  it("a nova tentativa declarada vale com rede e some sem rede", async () => {
    const queryClient = createQueryClient()

    const online = failing()
    const first = observe(queryClient, { queryFn: online, retry: 2 })
    await vi.waitFor(() =>
      expect(first.observer.getCurrentResult().isError).toBe(true)
    )
    first.unsubscribe()
    expect(online).toHaveBeenCalledTimes(3)

    onlineManager.setOnline(false)
    const offline = failing()
    const second = observe(queryClient, {
      queryKey: ["outra"],
      queryFn: offline,
      retry: 2,
    })
    await vi.waitFor(() =>
      expect(second.observer.getCurrentResult().isError).toBe(true)
    )
    second.unsubscribe()
    expect(offline).toHaveBeenCalledTimes(1)
  })

  it("busca com dado em andamento quando a rede cai pausa, sem erro", async () => {
    const queryClient = createQueryClient()
    let calls = 0
    const queryFn = vi.fn(async () => {
      calls += 1
      if (calls === 1) return ["Item A"]
      onlineManager.setOnline(false)
      throw offlineError()
    })
    // Pelo useQuery: o render que traz o dado é o que troca o modo.
    const { result } = renderHook(
      () => useQuery({ queryKey: itemsKey, queryFn, retryDelay: 0 }),
      {
        wrapper: ({ children }) => (
          <QueryClientProvider client={queryClient}>
            {children}
          </QueryClientProvider>
        ),
      }
    )
    await waitFor(() => expect(result.current.data).toEqual(["Item A"]))

    void result.current.refetch()

    await waitFor(() => expect(result.current.fetchStatus).toBe("paused"))
    expect(result.current.isError).toBe(false)
    expect(result.current.data).toEqual(["Item A"])
  })

  it("sem rede, voltar para a aba não busca a consulta em falha sem dado", async () => {
    const queryClient = createQueryClient()
    queryClient.mount()
    onlineManager.setOnline(false)
    const queryFn = reader()
    const { observer, unsubscribe } = observe(queryClient, { queryFn })
    await vi.waitFor(() =>
      expect(observer.getCurrentResult().isError).toBe(true)
    )

    focusManager.setFocused(false)
    focusManager.setFocused(true)

    expect(queryFn).toHaveBeenCalledTimes(1)
    unsubscribe()
    focusManager.setFocused(undefined)
    queryClient.unmount()
  })

  it("com rede, o foco desligado pela consulta continua desligado", () => {
    const queryClient = createQueryClient()

    const options = queryClient.defaultQueryOptions({
      queryKey: itemsKey,
      refetchOnWindowFocus: false,
    })
    const focus = options.refetchOnWindowFocus
    const query = queryClient.getQueryCache().build(queryClient, options)

    expect(typeof focus === "function" ? focus(query) : focus).toBe(false)
  })

  it("sem rede, o intervalo não busca a consulta em falha sem dado", async () => {
    vi.useFakeTimers()
    const queryClient = createQueryClient()
    onlineManager.setOnline(false)
    const queryFn = reader()
    const { observer, unsubscribe } = observe(queryClient, {
      queryFn,
      refetchInterval: 60_000,
    })
    await vi.waitFor(() =>
      expect(observer.getCurrentResult().isError).toBe(true)
    )

    await vi.advanceTimersByTimeAsync(120_000)

    expect(queryFn).toHaveBeenCalledTimes(1)
    unsubscribe()
  })

  it("depois de zerar a consulta aberta sem rede, ela falha em vez de pausar", async () => {
    const queryClient = createQueryClient()
    const queryFn = reader()
    const { observer, unsubscribe } = observe(queryClient, { queryFn })
    await vi.waitFor(() =>
      expect(observer.getCurrentResult().data).toEqual(["Item A"])
    )
    onlineManager.setOnline(false)

    await queryClient.resetQueries({ queryKey: itemsKey }).catch(() => {})

    await vi.waitFor(() =>
      expect(observer.getCurrentResult().isError).toBe(true)
    )
    expect(observer.getCurrentResult().fetchStatus).not.toBe("paused")
    expect(observer.getCurrentResult().data).toBeUndefined()
    unsubscribe()
  })

  it("gravação sai mesmo sem rede, mesmo com os padrões trocados", () => {
    const queryClient = createQueryClient()
    queryClient.setDefaultOptions({ mutations: { retry: false } })

    const options = queryClient.defaultMutationOptions<MutationOptions>({})

    expect(options.networkMode).toBe("always")
    expect(options.retry).toBe(false)
  })

  it("sem rede, a página seguinte falha sem mostrar a anterior", async () => {
    const queryClient = createQueryClient()
    const queryFn = reader()
    const observer = new QueryObserver(queryClient, {
      queryKey: ["itens", 1],
      queryFn,
      placeholderData: keepPreviousData,
    })
    const unsubscribe = observer.subscribe(() => {})
    await vi.waitFor(() =>
      expect(observer.getCurrentResult().data).toEqual(["Item A"])
    )
    onlineManager.setOnline(false)

    observer.setOptions({
      queryKey: ["itens", 2],
      queryFn,
      placeholderData: keepPreviousData,
    })

    await vi.waitFor(() =>
      expect(observer.getCurrentResult().isError).toBe(true)
    )
    expect(observer.getCurrentResult().data).toBeUndefined()
    unsubscribe()
  })

  it("leitura esperada (fetchQuery) com dado vencido falha sem rede", async () => {
    const queryClient = createQueryClient()
    queryClient.setQueryData(itemsKey, ["Item A"], { updatedAt: 0 })
    onlineManager.setOnline(false)
    const queryFn = reader(["Log Sul"])

    await expect(
      queryClient.fetchQuery({ queryKey: itemsKey, queryFn, staleTime: 0 })
    ).rejects.toThrow("Failed to fetch")
  })

  it("o fetchQuery que declara o modo fica com ele", async () => {
    const queryClient = createQueryClient()
    queryClient.setQueryData(itemsKey, ["Item A"], { updatedAt: 0 })
    onlineManager.setOnline(false)
    const queryFn = reader(["Log Sul"])

    void queryClient
      .fetchQuery({
        queryKey: itemsKey,
        queryFn,
        staleTime: 0,
        networkMode: "online",
      })
      .catch(() => {})

    await vi.waitFor(() =>
      expect(queryClient.getQueryState(itemsKey)?.fetchStatus).toBe("paused")
    )
  })

  it("depois de um fetchQuery, a invalidação sem rede volta a escolher pelo dado", async () => {
    const queryClient = createQueryClient()
    queryClient.mount()
    const queryFn = reader()
    const { observer, unsubscribe } = observe(queryClient, { queryFn })
    await vi.waitFor(() =>
      expect(observer.getCurrentResult().data).toEqual(["Item A"])
    )
    await queryClient.fetchQuery({ queryKey: itemsKey, queryFn, staleTime: 0 })
    onlineManager.setOnline(false)

    void queryClient.invalidateQueries({ queryKey: itemsKey })

    await vi.waitFor(() =>
      expect(observer.getCurrentResult().fetchStatus).toBe("paused")
    )
    expect(observer.getCurrentResult().isError).toBe(false)
    unsubscribe()
    queryClient.unmount()
  })

  it("fetchQuery com uma busca pausada da mesma consulta falha sem rede, sem esperar", async () => {
    const queryClient = createQueryClient()
    const queryFn = reader()
    const { observer, unsubscribe } = observe(queryClient, { queryFn })
    await vi.waitFor(() =>
      expect(observer.getCurrentResult().data).toEqual(["Item A"])
    )
    observer.setOptions(observer.options)
    onlineManager.setOnline(false)
    void observer.refetch()
    await vi.waitFor(() =>
      expect(observer.getCurrentResult().fetchStatus).toBe("paused")
    )

    await expect(
      queryClient.fetchQuery({ queryKey: itemsKey, queryFn, staleTime: 0 })
    ).rejects.toThrow("Failed to fetch")
    unsubscribe()
  })

  it("consulta que declara always só tenta de novo com rede", async () => {
    const queryClient = createQueryClient()
    onlineManager.setOnline(false)
    const queryFn = reader()
    const observer = new QueryObserver(queryClient, {
      queryKey: itemsKey,
      queryFn,
      networkMode: "always",
      retryDelay: 0,
    })
    const stop = observer.subscribe(() => {})

    await vi.waitFor(() =>
      expect(observer.getCurrentResult().isError).toBe(true)
    )
    expect(queryFn).toHaveBeenCalledTimes(1)
    stop()
  })

  it("a consulta que declara always não tem o retry embrulhado de novo", () => {
    const queryClient = createQueryClient()

    const first = queryClient.defaultQueryOptions({
      queryKey: itemsKey,
      networkMode: "always",
    })
    const again = queryClient.defaultQueryOptions(first)

    expect(again.retry).toBe(first.retry)
  })

  it("as funções do modo always são as mesmas a cada render", () => {
    const queryClient = createQueryClient()

    const first = queryClient.defaultQueryOptions({ queryKey: itemsKey })
    const second = queryClient.defaultQueryOptions({ queryKey: itemsKey })

    expect(second.retry).toBe(first.retry)
    expect(second.refetchOnWindowFocus).toBe(first.refetchOnWindowFocus)
    expect(second.refetchInterval).toBe(first.refetchInterval)
  })

  // Com dado na tela, nada muda sem rede; quando a
  // rede volta, o vencido é atualizado e a tela de falha refaz a leitura.
  describe("com dado na tela e sem rede", () => {
    async function loaded(
      queryClient: QueryClient,
      extra: { refetchInterval?: number } = {}
    ) {
      let version = 0
      const queryFn = vi.fn(async () => {
        if (!onlineManager.isOnline()) throw offlineError()
        version += 1
        return [`versão ${version}`]
      })
      const { observer, unsubscribe } = observe(queryClient, {
        queryFn,
        ...extra,
      })
      await vi.waitFor(() =>
        expect(observer.getCurrentResult().data).toEqual(["versão 1"])
      )
      // O render que traz o dado troca o modo: aqui, sem React, à mão.
      observer.setOptions(observer.options)
      return { observer, unsubscribe, queryFn }
    }

    it("voltar para a aba não muda a tela e não falha", async () => {
      const queryClient = createQueryClient()
      queryClient.mount()
      const { observer, unsubscribe, queryFn } = await loaded(queryClient)
      onlineManager.setOnline(false)
      queryClient.getQueryCache().find({ queryKey: itemsKey })?.invalidate()

      focusManager.setFocused(false)
      focusManager.setFocused(true)

      expect(observer.getCurrentResult().isError).toBe(false)
      expect(observer.getCurrentResult().data).toEqual(["versão 1"])
      expect(queryFn).toHaveBeenCalledTimes(1)
      unsubscribe()
      focusManager.setFocused(undefined)
      queryClient.unmount()
    })

    it("o intervalo não busca e a tela não falha", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      const queryClient = createQueryClient()
      const { observer, unsubscribe, queryFn } = await loaded(queryClient, {
        refetchInterval: 60_000,
      })
      onlineManager.setOnline(false)

      await vi.advanceTimersByTimeAsync(130_000)

      expect(observer.getCurrentResult().isError).toBe(false)
      expect(observer.getCurrentResult().data).toEqual(["versão 1"])
      expect(queryFn).toHaveBeenCalledTimes(1)
      unsubscribe()
    })

    it("o carregamento da rota e a invalidação esperam a rede, sem falha", async () => {
      const queryClient = createQueryClient()
      queryClient.mount()
      const { observer, unsubscribe, queryFn } = await loaded(queryClient)
      onlineManager.setOnline(false)

      void queryClient
        .query({ queryKey: itemsKey, queryFn, staleTime: 0 })
        .catch(() => {})
      void queryClient.invalidateQueries({ queryKey: itemsKey })

      await vi.waitFor(() =>
        expect(observer.getCurrentResult().fetchStatus).toBe("paused")
      )
      expect(observer.getCurrentResult().isError).toBe(false)
      expect(queryFn).toHaveBeenCalledTimes(1)

      onlineManager.setOnline(true)

      await vi.waitFor(() =>
        expect(observer.getCurrentResult().data).toEqual(["versão 2"])
      )
      unsubscribe()
      queryClient.unmount()
    })

    it("a tela de falha refaz a leitura quando a rede volta", async () => {
      const queryClient = createQueryClient()
      queryClient.mount()
      onlineManager.setOnline(false)
      const queryFn = reader()
      const { observer, unsubscribe } = observe(queryClient, { queryFn })
      await vi.waitFor(() =>
        expect(observer.getCurrentResult().isError).toBe(true)
      )

      onlineManager.setOnline(true)

      await vi.waitFor(() =>
        expect(observer.getCurrentResult().data).toEqual(["Item A"])
      )
      unsubscribe()
      queryClient.unmount()
    })

    it("com o servidor fora, a falha continua quando a rede volta", async () => {
      const queryClient = createTestQueryClient()
      queryClient.mount()
      onlineManager.setOnline(false)
      const queryFn = failing()
      const { observer, unsubscribe } = observe(queryClient, { queryFn })
      await vi.waitFor(() =>
        expect(observer.getCurrentResult().isError).toBe(true)
      )

      onlineManager.setOnline(true)

      await vi.waitFor(() => expect(queryFn).toHaveBeenCalledTimes(2))
      await vi.waitFor(() =>
        expect(observer.getCurrentResult().isError).toBe(true)
      )
      unsubscribe()
      queryClient.unmount()
    })
  })

  // Sem rede, o dado guardado aparece, menos o dado em tempo
  // real e o que já saiu do cache (5 minutos depois de sair da tela).
  describe("dado guardado sem rede", () => {
    it("voltar para uma tela vista há 1 minuto mostra o dado, sem buscar", async () => {
      const queryClient = createQueryClient()
      const queryFn = reader()
      const first = observe(queryClient, { queryFn })
      await vi.waitFor(() =>
        expect(first.observer.getCurrentResult().data).toEqual(["Item A"])
      )
      first.unsubscribe()
      onlineManager.setOnline(false)

      const again = observe(queryClient, { queryFn })

      expect(again.observer.getCurrentResult().data).toEqual(["Item A"])
      expect(again.observer.getCurrentResult().isError).toBe(false)
      await new Promise((resolve) => setTimeout(resolve, 20))
      expect(queryFn).toHaveBeenCalledTimes(1)
      again.unsubscribe()
    })

    it("dado em tempo real (gcTime 0) não fica guardado e falha", async () => {
      const queryClient = createQueryClient()
      const queryFn = reader(["lance de R$ 1.200"])
      const realtime = { staleTime: 0, gcTime: 0 }
      const first = new QueryObserver(queryClient, {
        queryKey: ["lances"],
        queryFn,
        ...realtime,
      })
      const stop = first.subscribe(() => {})
      await vi.waitFor(() =>
        expect(first.getCurrentResult().data).toEqual(["lance de R$ 1.200"])
      )
      stop()
      await new Promise((resolve) => setTimeout(resolve, 10))
      onlineManager.setOnline(false)

      const again = new QueryObserver(queryClient, {
        queryKey: ["lances"],
        queryFn,
        ...realtime,
      })
      const stopAgain = again.subscribe(() => {})

      await vi.waitFor(() =>
        expect(again.getCurrentResult().isError).toBe(true)
      )
      expect(again.getCurrentResult().data).toBeUndefined()
      stopAgain()
    })

    it("tela vista há 6 minutos já saiu do cache e falha", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      const queryClient = createQueryClient()
      const queryFn = reader()
      const first = observe(queryClient, { queryFn })
      await vi.waitFor(() =>
        expect(first.observer.getCurrentResult().data).toEqual(["Item A"])
      )
      first.unsubscribe()
      await vi.advanceTimersByTimeAsync(6 * 60_000)
      onlineManager.setOnline(false)

      const again = observe(queryClient, { queryFn })

      await vi.waitFor(() =>
        expect(again.observer.getCurrentResult().isError).toBe(true)
      )
      again.unsubscribe()
    })
  })

  it("gravação sem rede falha na primeira chamada e não sai quando a rede volta", async () => {
    const queryClient = createQueryClient()
    queryClient.mount()
    onlineManager.setOnline(false)
    const mutationFn = failing()
    const mutation = queryClient
      .getMutationCache()
      .build(queryClient, { mutationFn })

    await expect(mutation.execute(undefined)).rejects.toThrow("Failed to fetch")
    expect(mutation.state.isPaused).toBe(false)
    expect(mutation.state.status).toBe("error")

    onlineManager.setOnline(true)
    await new Promise((resolve) => setTimeout(resolve, 20))

    expect(mutationFn).toHaveBeenCalledTimes(1)
    queryClient.unmount()
  })

  it("a página que volta do histórico lê o estado de rede de novo", () => {
    const remove = syncOnlineStateOnPageShow()
    const onLine = vi.spyOn(window.navigator, "onLine", "get")
    onLine.mockReturnValue(false)

    window.dispatchEvent(
      Object.assign(new Event("pageshow"), { persisted: true })
    )

    expect(onlineManager.isOnline()).toBe(false)
    onLine.mockRestore()
    remove()
  })

  it("fora do navegador, não mexe no estado de rede (ROT-01)", () => {
    onlineManager.setOnline(false)
    vi.stubGlobal("window", undefined)

    createQueryClient()

    vi.unstubAllGlobals()
    expect(onlineManager.isOnline()).toBe(false)
  })

  it("começa sem rede quando o navegador está sem rede", () => {
    const onLine = vi.spyOn(window.navigator, "onLine", "get")
    onLine.mockReturnValue(false)

    createQueryClient()

    expect(onlineManager.isOnline()).toBe(false)
    onLine.mockRestore()
  })
})
