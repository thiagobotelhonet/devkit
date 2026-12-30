import { z } from "zod"

/* Linhas por página de toda listagem (TAB-09), para os limites mudarem num lugar só. */
export const MIN_PAGE_SIZE = 10
export const MAX_PAGE_SIZE = 100
export const DEFAULT_PAGE_SIZE = 20
export const PAGE_SIZES = [10, 20, 30, 40, 50]

export function pageSizeParam() {
  return z
    .number()
    .int()
    .min(MIN_PAGE_SIZE)
    .max(MAX_PAGE_SIZE)
    .default(DEFAULT_PAGE_SIZE)
    .catch(DEFAULT_PAGE_SIZE)
}

/* A API lê a página num int32: acima disto responde 400 InvalidRequest, e a tela mostraria erro em vez de ir à última página. */
export const MAX_PAGE = 2_147_483_647

export function pageParam() {
  return z.number().int().min(1).max(MAX_PAGE).default(1).catch(1)
}
