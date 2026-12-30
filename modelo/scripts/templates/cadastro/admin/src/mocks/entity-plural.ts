import { HttpResponse, http } from "msw"
import { hasMockSession } from "./auth-client"
import { isAdministratorActive, notActiveAccount } from "./identity-users"
import { apiUrl, problem, unauthorized } from "./problem"
import {
  invalidRequest,
  jsonBody,
  pagingOf,
  validationProblem,
} from "./requests"

type MockEntityName = {
  id: string
  name: string
  isActive: boolean
  createdAt: string
  updatedAt: string | null
  version: number
}

const seed = (): MockEntityName[] =>
  Array.from({ length: 24 }, (_, index) => {
    const number = `${index + 1}`.padStart(2, "0")
    return {
      id: `7b000000-0000-4000-8000-${`${index + 1}`.padStart(12, "0")}`,
      name: `{{Singular}} de exemplo ${number}`,
      isActive: (index + 1) % 6 !== 0,
      createdAt: `2026-01-${number}T12:00:00.000Z`,
      updatedAt: null,
      version: 1,
    }
  })

let items = seed()

/* Os testes partem da mesma carga. */
export function resetMockEntityPlural() {
  items = seed()
}

/* O NormalizeForSearch da API: sem acento, sem espaço sobrando e em minúsculas. */
const searchable = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase()

const notFound = () =>
  problem(404, {
    title: "Recurso não encontrado",
    code: "ModuleName.EntityNameNotFound",
    detail: "Est{{e}} {{singular}} não existe mais.",
  })

const nameTaken = () =>
  problem(409, {
    title: "Conflito",
    code: "ModuleName.EntityNameNameTaken",
    detail: "Já existe {{um}} {{singular}} com este nome.",
    field: "name",
  })

/* Sem sessão ou com a conta desativada, nenhuma rota responde. */
const refused = () => {
  if (!hasMockSession()) return unauthorized()
  if (!isAdministratorActive()) return notActiveAccount()
}

/* Os campos do pedido, limpos, ou a recusa. */
async function fieldsOf(request: Request, ownId?: string) {
  const body = await jsonBody(request)
  const name = typeof body.name === "string" ? body.name : ""
  if (!name.trim())
    return { refusal: validationProblem({ Name: ["Informe o nome."] }) }
  if (name.length > 200)
    return {
      refusal: validationProblem({ Name: ["Use no máximo 200 caracteres."] }),
    }
  const isTaken = items.some(
    (item) => item.id !== ownId && searchable(item.name) === searchable(name)
  )
  return {
    body,
    isTaken,
    fields: {
      name: name.trim().replace(/\s+/g, " "),
      isActive: body.isActive !== false,
    },
  }
}

const compare = (a: MockEntityName, b: MockEntityName, field: string | null) =>
  field === "createdAt"
    ? a.createdAt.localeCompare(b.createdAt)
    : searchable(a.name).localeCompare(searchable(b.name))

export const entityPluralHandlers = [
  http.get(apiUrl("{{caminhoDaApi}}"), ({ request }) => {
    const url = new URL(request.url)
    const paging = pagingOf(url)
    if (!paging) return refused() ?? invalidRequest()
    const search = searchable(url.searchParams.get("search") ?? "")
    const isActive = url.searchParams.get("isActive")
    const direction = url.searchParams.get("direction") === "Desc" ? -1 : 1
    const found = items
      .filter((item) => searchable(item.name).includes(search))
      .filter((item) => isActive === null || `${item.isActive}` === isActive)
      .sort(
        (a, b) => direction * compare(a, b, url.searchParams.get("sortBy"))
      )
    const { page, pageSize } = paging
    return (
      refused() ??
      HttpResponse.json({
        items: found.slice((page - 1) * pageSize, page * pageSize),
        page,
        pageSize,
        total: found.length,
        totalPages: Math.ceil(found.length / pageSize),
      })
    )
  }),

  http.get(apiUrl("{{caminhoDaApi}}/:id"), ({ params }) => {
    const item = items.find(({ id }) => id === params.id)
    return refused() ?? (item ? HttpResponse.json(item) : notFound())
  }),

  http.post(apiUrl("{{caminhoDaApi}}"), async ({ request }) => {
    const refusal = refused()
    if (refusal) return refusal
    const sent = await fieldsOf(request)
    if (sent.refusal) return sent.refusal
    if (sent.isTaken) return nameTaken()
    const item: MockEntityName = {
      id: crypto.randomUUID(),
      ...sent.fields,
      createdAt: new Date().toISOString(),
      updatedAt: null,
      version: 1,
    }
    items = [...items, item]
    return HttpResponse.json(item, { status: 201 })
  }),

  http.put(apiUrl("{{caminhoDaApi}}/:id"), async ({ request, params }) => {
    const refusal = refused()
    if (refusal) return refusal
    const sent = await fieldsOf(request, String(params.id))
    if (sent.refusal) return sent.refusal
    const current = items.find(({ id }) => id === params.id)
    if (!current) return notFound()
    if (sent.body.version !== current.version)
      return problem(409, {
        title: "Conflito",
        code: "ModuleName.EntityNameChanged",
        detail:
          "Outra pessoa alterou est{{e}} {{singular}} enquanto você editava. Nada foi gravado.",
      })
    if (sent.isTaken) return nameTaken()
    const item: MockEntityName = {
      ...current,
      ...sent.fields,
      updatedAt: new Date().toISOString(),
      version: current.version + 1,
    }
    items = items.map((other) => (other.id === item.id ? item : other))
    return HttpResponse.json(item)
  }),

  http.delete(apiUrl("{{caminhoDaApi}}/:id"), ({ params }) => {
    const refusal = refused()
    if (refusal) return refusal
    if (!items.some(({ id }) => id === params.id)) return notFound()
    items = items.filter(({ id }) => id !== params.id)
    return new HttpResponse(null, { status: 204 })
  }),
]
