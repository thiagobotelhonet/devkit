import { problem } from "./problem"

export const invalidRequest = () =>
  problem(400, { title: "Requisição inválida", code: "InvalidRequest" })

const maximumPageSize = 100
const maximumInt32 = 2_147_483_647

/*
 * Como o PagedRequest da API: página abaixo de 1 vira 1; tamanho abaixo de 1 vira 20, acima de 100 vira 100. Valor que
 * não cabe num int32 não é lido e volta 400 InvalidRequest.
 */
export function pagingOf(url: URL) {
  const read = (name: string, fallback: number) => {
    const value = url.searchParams.get(name)
    return value === null ? fallback : Number(value)
  }
  const page = read("page", 1)
  const pageSize = read("pageSize", 20)
  const isInt32 = (value: number) =>
    Number.isInteger(value) && Math.abs(value) <= maximumInt32
  if (!isInt32(page) || !isInt32(pageSize)) return undefined
  return {
    page: Math.max(page, 1),
    pageSize: pageSize < 1 ? 20 : Math.min(pageSize, maximumPageSize),
  }
}

export const validationProblem = (errors: Record<string, string[]>) =>
  problem(400, { title: "Requisição inválida", code: "Validation", errors })

export async function jsonBody(request: Request) {
  const body: unknown = await request.json().catch(() => undefined)
  return body instanceof Object ? (body as Record<string, unknown>) : {}
}
