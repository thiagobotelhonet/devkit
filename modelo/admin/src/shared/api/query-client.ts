import {
  type DefaultError,
  type DefaultedQueryObserverOptions,
  type FetchQueryOptions,
  type MutationOptions,
  onlineManager,
  type Query,
  QueryClient,
  type QueryClientConfig,
  type QueryKey,
  type QueryObserverOptions,
  type QueryOptions,
  type RefetchOptions,
  type RefetchQueryFilters,
} from "@tanstack/react-query"
import { isRetryableError } from "./client"

type Defaulted = DefaultedQueryObserverOptions<
  unknown,
  DefaultError,
  unknown,
  unknown,
  QueryKey
>
type AnyQuery = Query<unknown, DefaultError, unknown, QueryKey>

/** O que a consulta pedia antes de o cliente escolher o modo de rede. */
type Original = Pick<
  Defaulted,
  "retry" | "refetchOnWindowFocus" | "refetchInterval"
>

/**
 * Marca das opções cujo modo de rede o cliente escolheu, com os valores
 * originais: a escolha é refeita a partir deles, nunca das opções já trocadas.
 */
const networkChoice = Symbol("networkChoice")
/** Pedido do `fetchQuery`: sai mesmo sem rede, com ou sem dado guardado. */
const alwaysFetch = Symbol("alwaysFetch")
/** O `retry` original da consulta que declara "always". */
const declaredAlways = Symbol("declaredAlways")
type Chosen = Defaulted & {
  [networkChoice]?: Original
  [alwaysFetch]?: boolean
  [declaredAlways]?: Pick<Original, "retry">
}

function shouldRetry(
  retry: Original["retry"],
  failureCount: number,
  error: DefaultError
) {
  if (typeof retry === "function") return retry(failureCount, error)
  if (typeof retry === "number") return failureCount < retry
  // Sem valor, o TanStack tenta três vezes no navegador.
  return retry ?? failureCount < 3
}

/** O valor da opção, ou o que ela devolve para a consulta. */
function resolve<T>(
  value: T | ((query: AnyQuery) => T) | undefined,
  query: AnyQuery,
  fallback: T
): T {
  const resolved =
    typeof value === "function"
      ? (value as (query: AnyQuery) => T)(query)
      : value
  return resolved ?? fallback
}

function sameOriginal(a: Original, b: Original) {
  return (
    a.retry === b.retry &&
    a.refetchOnWindowFocus === b.refetchOnWindowFocus &&
    a.refetchInterval === b.refetchInterval
  )
}

function alwaysOptionsFor(original: Original): Original {
  return {
    retry: (failureCount, error) =>
      onlineManager.isOnline() &&
      shouldRetry(original.retry, failureCount, error),
    refetchOnWindowFocus: (query) =>
      onlineManager.isOnline() &&
      resolve(original.refetchOnWindowFocus, query, true),
    refetchInterval: (query) =>
      onlineManager.isOnline()
        ? resolve(original.refetchInterval, query, false)
        : false,
  }
}

/**
 * O cliente do app. Escolhe o modo de rede de cada consulta que não declara um
 * e faz toda gravação sair mesmo sem rede, para ela falhar com o aviso de
 * conexão em vez de esperar a rede e sair sozinha depois (API-12,
 * DB-WEB-15).
 */
class AppQueryClient extends QueryClient {
  /**
   * As funções do modo "always", uma vez por consulta. Recriadas a cada
   * render, deixariam as opções do observador sempre diferentes, e o cache
   * avisaria a mudança a cada render de cada tela.
   */
  #alwaysOptions = new Map<string, { original: Original; options: Original }>()

  /** A nova tentativa só com rede, uma função por valor de `retry`. */
  #retryByValue = new Map<Original["retry"], Original["retry"]>()

  #retryWithNetwork(retry: Original["retry"]): Original["retry"] {
    let guarded = this.#retryByValue.get(retry)
    if (!guarded) {
      guarded = (failureCount, error) =>
        onlineManager.isOnline() && shouldRetry(retry, failureCount, error)
      this.#retryByValue.set(retry, guarded)
    }
    return guarded
  }

  constructor(config?: QueryClientConfig) {
    super(config)
    this.getQueryCache().subscribe((event) => {
      if (event.type === "removed") {
        this.#alwaysOptions.delete(event.query.queryHash)
      }
    })
  }

  /**
   * Escolhe o modo de rede pelo dado guardado (DB-WEB-15). Com dado, a
   * busca espera a rede e o dado continua na tela, sem falha. Sem dado, a
   * chamada sai mesmo sem rede e falha na hora com o aviso de conexão. Nesse
   * caso, a nova tentativa, a busca ao
   * voltar para a aba e o intervalo só valem com rede: sem isso, a tela de
   * falha voltaria ao esqueleto a cada tentativa. O `fetchQuery` sempre sai,
   * mas as opções guardadas continuam marcadas, para a próxima busca voltar a
   * escolher pelo dado.
   */
  #chooseNetworkMode(
    chosen: Chosen,
    original: Original,
    queryHash = chosen.queryHash
  ): Chosen {
    const { [alwaysFetch]: fetching, ...options } = chosen
    const hasData =
      this.getQueryCache().get(queryHash)?.state.data !== undefined
    if (hasData && !fetching) {
      return {
        ...options,
        ...original,
        networkMode: "online",
        [networkChoice]: original,
      }
    }
    let cached = this.#alwaysOptions.get(queryHash)
    if (!cached || !sameOriginal(cached.original, original)) {
      cached = { original, options: alwaysOptionsFor(original) }
      this.#alwaysOptions.set(queryHash, cached)
    }
    return {
      ...options,
      networkMode: "always",
      ...cached.options,
      [networkChoice]: original,
    }
  }

  override defaultQueryOptions<
    TQueryFnData = unknown,
    TError = DefaultError,
    TData = TQueryFnData,
    TQueryData = TQueryFnData,
    TQueryKey extends QueryKey = QueryKey,
    TPageParam = never,
  >(
    options:
      | QueryObserverOptions<
          TQueryFnData,
          TError,
          TData,
          TQueryData,
          TQueryKey,
          TPageParam
        >
      | DefaultedQueryObserverOptions<
          TQueryFnData,
          TError,
          TData,
          TQueryData,
          TQueryKey
        >
  ): DefaultedQueryObserverOptions<
    TQueryFnData,
    TError,
    TData,
    TQueryData,
    TQueryKey
  > {
    type Result = DefaultedQueryObserverOptions<
      TQueryFnData,
      TError,
      TData,
      TQueryData,
      TQueryKey
    >
    // O useQuery passa as mesmas opções por aqui mais de uma vez a cada render:
    // as já escolhidas são refeitas a partir dos originais.
    const declared = (options as unknown as Chosen)[declaredAlways]
    if (declared) {
      return {
        ...options,
        retry: this.#retryWithNetwork(declared.retry),
      } as unknown as Result
    }
    const original = (options as unknown as Chosen)[networkChoice]
    if (original) {
      return this.#chooseNetworkMode(
        options as unknown as Chosen,
        original
      ) as unknown as Result
    }
    const defaulted = super.defaultQueryOptions(options)
    // A consulta que declara "always" também só tenta
    // de novo com rede: sem rede, a falha aparece sem a espera da nova
    // tentativa.
    if (defaulted.networkMode === "always") {
      const always = defaulted as unknown as Defaulted
      return {
        ...always,
        retry: this.#retryWithNetwork(always.retry),
        [declaredAlways]: { retry: always.retry },
      } as unknown as Result
    }
    if (defaulted.networkMode !== undefined) return defaulted
    const base = defaulted as unknown as Chosen
    return this.#chooseNetworkMode(base, {
      retry: base.retry,
      refetchOnWindowFocus: base.refetchOnWindowFocus,
      refetchInterval: base.refetchInterval,
    }) as unknown as Result
  }

  /**
   * O resetQueries e o invalidateQueries buscam com as opções do último render.
   * Depois de zerar uma consulta, elas ainda diriam "online", e a busca sem
   * rede pausaria em vez de falhar. Só as consultas do filtro são refeitas.
   */
  override refetchQueries<TTaggedQueryKey extends QueryKey = QueryKey>(
    filters?: RefetchQueryFilters<TTaggedQueryKey>,
    options?: RefetchOptions
  ): Promise<void> {
    for (const query of this.getQueryCache().findAll(filters)) {
      // Desativada ou estática, a consulta não é buscada pelo super.
      if (query.isDisabled() || query.isStatic()) continue
      const chosen = query.options as unknown as Chosen
      const original = chosen[networkChoice]
      if (!original) continue
      query.setOptions(
        this.#chooseNetworkMode(
          chosen,
          original,
          query.queryHash
        ) as unknown as QueryOptions<unknown, DefaultError, unknown, QueryKey>
      )
    }
    return super.refetchQueries(filters, options)
  }

  /**
   * Quem chama o `fetchQuery` espera a resposta antes de seguir (um clique, um
   * envio). Sem rede, a leitura falha em vez de esperar a rede e
   * terminar sozinha depois, salvando ou trocando campos sem a pessoa pedir
   * Os carregamentos de rota usam o `query`, que não passa por aqui.
   */
  override fetchQuery<
    TQueryFnData,
    TError = DefaultError,
    TData = TQueryFnData,
    TQueryKey extends QueryKey = QueryKey,
    TPageParam = never,
  >(
    options: FetchQueryOptions<
      TQueryFnData,
      TError,
      TData,
      TQueryKey,
      TPageParam
    >
  ): Promise<TData> {
    if (options.networkMode !== undefined) return super.fetchQuery(options)
    // Uma busca pausada da mesma consulta (o foco sem rede, por exemplo) seria
    // devolvida no lugar desta, e a ação esperaria a rede. Ela é cancelada sem
    // aviso, e esta sai na hora.
    const { queryHash } = this.defaultQueryOptions(options)
    const paused = this.getQueryCache().get(queryHash)
    if (paused?.state.fetchStatus === "paused") {
      void paused.cancel({ silent: true })
    }
    return super.fetchQuery({
      ...options,
      [alwaysFetch]: true,
    } as typeof options)
  }

  override defaultMutationOptions<
    // biome-ignore lint/suspicious/noExplicitAny: a assinatura repete a do QueryClient
    T extends MutationOptions<any, any, any, any>,
  >(options?: T): T {
    const defaulted = super.defaultMutationOptions(options)
    if (defaulted.networkMode !== undefined) return defaulted
    return { ...defaulted, networkMode: "always" }
  }
}

/**
 * A página que volta pelo back/forward cache não cria o cliente de novo nem
 * recebe os eventos de rede que perdeu: o estado de rede é lido outra vez
 * (DB-WEB-15).
 */
export function syncOnlineStateOnPageShow(win: Window = window) {
  function onPageShow(event: PageTransitionEvent) {
    if (event.persisted) onlineManager.setOnline(win.navigator.onLine)
  }
  win.addEventListener("pageshow", onPageShow)
  return () => win.removeEventListener("pageshow", onPageShow)
}

export function createQueryClient() {
  /* O onlineManager começa "com rede" e só muda com os eventos do navegador.
     Só no navegador: no Node existe navigator sem onLine (ROT-01). */
  const onLine =
    typeof window === "undefined" ? undefined : window.navigator?.onLine
  if (typeof onLine === "boolean") onlineManager.setOnline(onLine)

  return new AppQueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (count, error) => count < 1 && isRetryableError(error),
      },
      mutations: { retry: false },
    },
  })
}
