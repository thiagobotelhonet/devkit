import { HttpResponse, http } from "msw"
import { hasMockSession } from "./auth-client"
import { apiUrl, problem, unauthorized } from "./problem"

/* O administrador simulado que entrou (o handlers.ts responde o /me com ele). */
export const mockUser = {
  id: "5f0c3a52-8d9e-4b7a-9c61-2f4e8a1b7d30",
  userName: "Alex Silva",
  userEmail: "demo@example.com",
  roles: ["Administrator"],
}

type MockUser = {
  id: string
  subject: string
  userName: string
  userEmail: string
  isActive: boolean
  tokensValidAfter: string
}

/* Instante fixo da carga: os tokens anteriores a ele já não valiam. */
const seedTokensValidAfter = "2026-01-01T00:00:00.000Z"

const seedNames = [
  "Bruna Costa",
  "Caio Mendes",
  "Daniela Rocha",
  "Eduardo Lima",
  "Fernanda Alves",
  "Gabriel Souza",
  "Helena Martins",
  "Igor Pereira",
  "Juliana Ribeiro",
  "Kleber Andrade",
  "Larissa Gomes",
  "Marcelo Teixeira",
  "Natália Barbosa",
  "Otávio Cardoso",
  "Patrícia Moreira",
  "Rafael Nunes",
  "Sabrina Freitas",
  "Thiago Araújo",
  "Úrsula Campos",
  "Vinícius Duarte",
  "Wesley Pinto",
  "Yasmin Correia",
  "Zeca Monteiro",
  "Maria Aparecida dos Santos Albuquerque de Vasconcelos",
]

const inactiveSeeds = new Set([4, 11, 18])

/* Marcador fixo; o scripts/check-build.mjs falha se ele chegar ao dist/. */
const seedEmailDomain = "devkit-produto-mock.example"

function seedId(prefix: string, index: number) {
  return `${prefix}-0000-4000-8000-${String(index).padStart(12, "0")}`
}

function emailOf(name: string) {
  const [first, last] = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(" ")
  return `${first}.${last}@${seedEmailDomain}`
}

/* Os ids da carga ficam depois do id do Alex, porque a API ordena por id: o Alex fica na página 1. */
function seedUsers(): MockUser[] {
  return [
    {
      id: mockUser.id,
      subject: "0b6f1c2e-6c1d-4f0e-9a51-3d2c4b5a6e7f",
      userName: mockUser.userName,
      userEmail: mockUser.userEmail,
      isActive: true,
      tokensValidAfter: seedTokensValidAfter,
    },
    ...seedNames.map((userName, index) => ({
      id: seedId("6a000000", index + 1),
      subject: seedId("c0000000", index + 1),
      userName,
      userEmail: emailOf(userName),
      isActive: !inactiveSeeds.has(index + 1),
      tokensValidAfter: seedTokensValidAfter,
    })),
  ]
}

let users = seedUsers()

/* Os testes partem da mesma carga. */
export function resetMockUsers() {
  users = seedUsers()
}

/*
 * Simula outro administrador desativando o Alex enquanto a gravação dele esperava a trava: a API confere de novo sob a
 * trava e responde 403 Authorization.ResourceDenied. Na tela não dá para chegar aqui (o Alex não se desativa); é para
 * os testes.
 */
export function deactivateMockAdministrator() {
  users = users.map((user) =>
    user.id === mockUser.id ? { ...user, isActive: false } : user
  )
}

export const isAdministratorActive = () =>
  users.some((user) => user.id === mockUser.id && user.isActive)

const resourceDenied = () =>
  problem(403, {
    title: "Acesso negado",
    code: "Authorization.ResourceDenied",
    detail: "Acesso ao recurso não autorizado.",
  })

/* Fora da gravação, a API nem reconhece a conta desativada: a resposta é esta, em qualquer leitura. */
export const notActiveAccount = () =>
  problem(401, {
    title: "Conta sem acesso.",
    code: "Identity.LocalAccountNotActive",
    detail: "A conta não tem acesso ativo.",
  })

const invalidRequest = () =>
  problem(400, { title: "Requisição inválida", code: "InvalidRequest" })

const maximumPageSize = 100
const maximumInt32 = 2_147_483_647

/*
 * Como o PagedRequest da API: página abaixo de 1 vira 1; tamanho abaixo de 1 vira 20, acima de 100 vira 100. Valor que
 * não cabe num int32 não é lido e volta 400 InvalidRequest.
 */
function pagingOf(url: URL) {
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

const required = (field: string) => `O campo ${field} é obrigatório.`
const tooLong = (field: string, max: number) =>
  `O campo ${field} deve ter no máximo ${max} caracteres.`
/* O ValidationMessages.InvalidCharacters da API: a mesma frase em todo campo, sem o nome dele. */
const invalidCharacters =
  "Há caracteres que não podem ser gravados, como a tabulação."

/* O TextCleaning.IsStorable da API: controle (C0, DEL e C1), surrogate solto, U+FFFE e U+FFFF. */
const isStorable = (text: string) => !/[\p{Cc}\p{Cs}\uFFFE\uFFFF]/u.test(text)

/* As conferências do RegisterUserValidator da API, com os nomes PascalCase dela. */
function registrationErrors(body: Record<string, unknown>) {
  const errors: Record<string, string[]> = {}
  const add = (field: string, message: string) => {
    errors[field] = [...(errors[field] ?? []), message]
  }
  const text = (value: unknown) => (typeof value === "string" ? value : "")
  const subject = text(body.subject)
  const userName = text(body.userName)
  const userEmail = text(body.userEmail)

  if (!subject.trim()) add("Subject", required("Subject"))
  else if (subject !== subject.trim())
    add("Subject", "O campo Subject não pode ter espaço nas pontas.")
  if (subject.length > 255) add("Subject", tooLong("Subject", 255))
  if (!isStorable(subject)) add("Subject", invalidCharacters)
  if (!userName.trim()) add("UserName", required("UserName"))
  if (userName.length > 200) add("UserName", tooLong("UserName", 200))
  if (!isStorable(userName)) add("UserName", invalidCharacters)
  if (!userEmail.trim()) add("UserEmail", required("UserEmail"))
  else if (!/^[^@]+@[^@]+$/.test(userEmail))
    add("UserEmail", "O campo UserEmail deve ser um e-mail válido.")
  if (userEmail.length > 254) add("UserEmail", tooLong("UserEmail", 254))
  if (!isStorable(userEmail)) add("UserEmail", invalidCharacters)
  return errors
}

const validationProblem = (errors: Record<string, string[]>) =>
  problem(400, { title: "Requisição inválida", code: "Validation", errors })

async function jsonBody(request: Request) {
  const body: unknown = await request.json().catch(() => undefined)
  return body instanceof Object ? (body as Record<string, unknown>) : {}
}

export const identityUsersHandlers = [
  http.get(apiUrl("identity/users"), ({ request }) => {
    if (!hasMockSession()) return unauthorized()
    if (!isAdministratorActive()) return notActiveAccount()
    const paging = pagingOf(new URL(request.url))
    if (!paging) return invalidRequest()
    const { page, pageSize } = paging
    const sorted = [...users].sort((a, b) => a.id.localeCompare(b.id))
    return HttpResponse.json({
      items: sorted.slice((page - 1) * pageSize, page * pageSize),
      page,
      pageSize,
      total: sorted.length,
      totalPages: Math.ceil(sorted.length / pageSize),
    })
  }),

  http.post(apiUrl("identity/users"), async ({ request }) => {
    if (!hasMockSession()) return unauthorized()
    const body = await jsonBody(request)
    const errors = registrationErrors(body)
    if (Object.keys(errors).length > 0) return validationProblem(errors)
    if (!isAdministratorActive()) return resourceDenied()
    const subject = String(body.subject)
    if (users.some((user) => user.subject === subject))
      return problem(409, {
        title: "Conflito",
        code: "Identity.AlreadyLinked",
        detail: "Identidade já vinculada.",
      })
    const user: MockUser = {
      id: crypto.randomUUID(),
      subject,
      userName: String(body.userName),
      userEmail: String(body.userEmail),
      isActive: true,
      tokensValidAfter: new Date().toISOString(),
    }
    users = [...users, user]
    return HttpResponse.json(
      { id: user.id, subject: user.subject },
      { status: 201 }
    )
  }),

  http.put(
    apiUrl("identity/users/:userId/access"),
    async ({ request, params }) => {
      if (!hasMockSession()) return unauthorized()
      const body = await jsonBody(request)
      if (
        typeof body.isActive !== "boolean" ||
        typeof body.revokeTokens !== "boolean"
      )
        return invalidRequest()
      if (!isAdministratorActive()) return resourceDenied()
      if (params.userId === mockUser.id && !body.isActive)
        return problem(409, {
          title: "Conflito",
          code: "Identity.SelfDeactivation",
          detail: "Use outro administrador para desativar esta conta.",
        })
      const target = users.find((user) => user.id === params.userId)
      if (!target)
        return problem(404, {
          title: "Recurso não encontrado",
          code: "Identity.NotFound",
          detail: "Usuário não encontrado.",
        })
      const isActive = body.isActive
      /* Encerrar sessões (ativo com revokeTokens) não reativa quem está desativado. */
      if (isActive && body.revokeTokens && !target.isActive)
        return problem(409, {
          title: "Conflito",
          code: "Identity.NotActive",
          detail:
            "Esta conta não está mais ativa: outro administrador a desativou. Não há sessão para encerrar.",
        })
      /* Desativar grava o corte sempre, mesmo com revokeTokens falso. */
      const tokensValidAfter =
        !isActive || body.revokeTokens
          ? new Date().toISOString()
          : target.tokensValidAfter
      users = users.map((user) =>
        user.id === target.id ? { ...user, isActive, tokensValidAfter } : user
      )
      return HttpResponse.json({ id: target.id, isActive, tokensValidAfter })
    }
  ),
]
