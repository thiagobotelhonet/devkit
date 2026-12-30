import type { components } from "./api-contract.gen"

/* Um corpo como o contrato da API o descreve, pelo nome do OpenAPI. O teste de
   esquema de cada módulo confere o esquema do Zod com ele (API-11). */
export type ApiContract = components["schemas"]

/* O `totalPages` do PagedResult é calculado na API e sempre vem na resposta,
   mas o OpenAPI o marca opcional por não ter setter. */
export type ApiPagedContract<Name extends keyof ApiContract> =
  ApiContract[Name] & { totalPages: number }
