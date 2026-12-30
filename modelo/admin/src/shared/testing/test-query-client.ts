import { createQueryClient } from "@/shared/api/query-client"

/* O cliente do projeto, sem nova tentativa, para testes. Os padrões são
   espalhados, não trocados: o resto do que o `createQueryClient` decide
   continua valendo. */
export function createTestQueryClient() {
  const queryClient = createQueryClient()
  const defaults = queryClient.getDefaultOptions()
  queryClient.setDefaultOptions({
    queries: { ...defaults.queries, retry: false },
    mutations: { ...defaults.mutations, retry: false },
  })
  return queryClient
}
