import { HttpResponse, http } from "msw"
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"
import { z } from "zod"
import { resetMockAuth, signInMockUser } from "@/mocks/auth-client"
import {
  deactivateMockAdministrator,
  mockUser,
  resetMockUsers,
} from "@/mocks/identity-users"
import { server } from "@/mocks/node"
import { readApiProblem } from "@/shared/api/api-problem"
import { apiBaseUrl, errorMessage } from "@/shared/api/client"
import { fetchUsers, linkUser, updateUserAccess } from "../api/users.services"
import { linkUserInputSchema } from "../types/users.schemas"

const usersUrl = new URL("identity/users", apiBaseUrl).href
const accessUrl = new URL("identity/users/:userId/access", apiBaseUrl).href

beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
beforeEach(() => {
  resetMockAuth()
  resetMockUsers()
  signInMockUser()
})
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

async function failure(promise: Promise<unknown>) {
  return promise.then(
    () => {
      throw new Error("expected a failure")
    },
    (error: unknown) => error
  )
}

describe("fetchUsers", () => {
  it("traduz pagina e porPagina para page e pageSize e lê o PagedResult", async () => {
    const asked = vi.fn()
    server.events.on("request:start", ({ request }) => asked(request.url))

    const page = await fetchUsers({ pagina: 2, porPagina: 10 })

    expect(asked).toHaveBeenCalledWith(`${usersUrl}?page=2&pageSize=10`)
    expect(page).toMatchObject({
      page: 2,
      pageSize: 10,
      total: 25,
      totalPages: 3,
    })
    expect(page.items).toHaveLength(10)
    server.events.removeAllListeners()
  })

  it("página além do fim, até o teto do pageParam, volta vazia com o total real", async () => {
    const page = await fetchUsers({ pagina: 2_147_483_647, porPagina: 100 })

    expect(page).toMatchObject({
      items: [],
      page: 2_147_483_647,
      total: 25,
      totalPages: 1,
    })
  })

  it("repassa o AbortSignal da consulta", async () => {
    const controller = new AbortController()
    controller.abort()

    await expect(
      fetchUsers({ pagina: 1, porPagina: 20 }, controller.signal)
    ).rejects.toThrow()
  })

  it("resposta fora do contrato é erro", async () => {
    server.use(
      http.get(usersUrl, () =>
        HttpResponse.json({ items: [{ id: "x" }], page: 1 })
      )
    )

    await expect(
      fetchUsers({ pagina: 1, porPagina: 20 })
    ).rejects.toBeInstanceOf(z.ZodError)
  })
})

describe("linkUser", () => {
  it("devolve o id e o subject do vínculo criado", async () => {
    const linked = await linkUser({
      subject: "9d1e2f3a-0000-4000-8000-000000000099",
      userName: "Nova Pessoa",
      userEmail: "nova@example.com",
    })

    expect(linked.subject).toBe("9d1e2f3a-0000-4000-8000-000000000099")
  })

  it("400 traz os erros de campo com o nome do formulário", async () => {
    const error = await failure(
      linkUser({ subject: " x", userName: "", userEmail: "sem-arroba" })
    )

    const problem = readApiProblem(error)
    expect(problem?.code).toBe("Validation")
    expect(Object.keys(problem?.fieldErrors ?? {}).sort()).toEqual([
      "subject",
      "userEmail",
      "userName",
    ])
  })

  it("400 de caractere que a API não grava vem em cada campo", async () => {
    const error = await failure(
      linkUser({
        subject: "a\u0000b",
        userName: "Ana\tLima",
        userEmail: "ana\uFFFE@example.com",
      })
    )

    const problem = readApiProblem(error)
    expect(problem?.code).toBe("Validation")
    expect(problem?.fieldErrors).toEqual({
      subject: ["Há caracteres que não podem ser gravados, como a tabulação."],
      userName: ["Há caracteres que não podem ser gravados, como a tabulação."],
      userEmail: [
        "Há caracteres que não podem ser gravados, como a tabulação.",
      ],
    })
  })

  it("403 Authorization.ResourceDenied quando quem age deixou de ser administrador ativo", async () => {
    deactivateMockAdministrator()

    const error = await failure(
      linkUser({ subject: "a", userName: "b", userEmail: "c@example.com" })
    )

    expect(readApiProblem(error)).toMatchObject({
      status: 403,
      code: "Authorization.ResourceDenied",
    })
  })

  it("409 mostra o detail da API", async () => {
    const first = {
      subject: "9d1e2f3a-0000-4000-8000-000000000098",
      userName: "Pessoa Repetida",
      userEmail: "repetida@example.com",
    }
    await linkUser(first)

    const error = await failure(linkUser(first))

    expect(readApiProblem(error)?.code).toBe("Identity.AlreadyLinked")
    expect(errorMessage(error, "action")).toBe("Identidade já vinculada.")
  })

  it("503 pede para conferir antes de repetir", async () => {
    server.use(
      http.post(usersUrl, () =>
        HttpResponse.json(
          { status: 503, title: "Indisponível", code: "CommitOutcomeUnknown" },
          {
            status: 503,
            headers: { "Content-Type": "application/problem+json" },
          }
        )
      )
    )

    const error = await failure(
      linkUser({ subject: "a", userName: "b", userEmail: "c@example.com" })
    )

    expect(errorMessage(error, "action")).toBe(
      "Não foi possível confirmar se a gravação aconteceu. Confira os dados antes de tentar de novo."
    )
  })
})

describe("updateUserAccess", () => {
  it("envia a situação e a revogação no corpo", async () => {
    const body = vi.fn()
    server.use(
      http.put(accessUrl, async ({ request, params }) => {
        body(params.userId, await request.json())
        return HttpResponse.json({
          id: params.userId,
          isActive: false,
          tokensValidAfter: "2026-11-17T12:00:00Z",
        })
      })
    )
    const userId = "6a000000-0000-4000-8000-000000000001"

    await updateUserAccess(userId, { isActive: false, revokeTokens: false })

    expect(body).toHaveBeenCalledWith(userId, {
      isActive: false,
      revokeTokens: false,
    })
  })

  it("409 ao desativar a própria conta traz o detail da API", async () => {
    const error = await failure(
      updateUserAccess(mockUser.id, { isActive: false, revokeTokens: false })
    )

    expect(readApiProblem(error)?.code).toBe("Identity.SelfDeactivation")
    expect(errorMessage(error, "action")).toBe(
      "Use outro administrador para desativar esta conta."
    )
  })

  it("desativar grava tokensValidAfter mesmo sem revokeTokens; reativar sem revokeTokens o mantém", async () => {
    const userId = "6a000000-0000-4000-8000-000000000001"

    const deactivated = await updateUserAccess(userId, {
      isActive: false,
      revokeTokens: false,
    })
    const reactivated = await updateUserAccess(userId, {
      isActive: true,
      revokeTokens: false,
    })

    expect(deactivated.tokensValidAfter).not.toBe("2026-01-01T00:00:00.000Z")
    expect(reactivated.tokensValidAfter).toBe(deactivated.tokensValidAfter)
  })

  it("403 Authorization.ResourceDenied quando quem age deixou de ser administrador ativo", async () => {
    deactivateMockAdministrator()

    const error = await failure(
      updateUserAccess("6a000000-0000-4000-8000-000000000001", {
        isActive: false,
        revokeTokens: false,
      })
    )

    expect(readApiProblem(error)).toMatchObject({
      status: 403,
      code: "Authorization.ResourceDenied",
    })
  })

  it("404 para usuário que não existe", async () => {
    const error = await failure(
      updateUserAccess("6a000000-0000-4000-8000-000000000999", {
        isActive: true,
        revokeTokens: false,
      })
    )

    expect(readApiProblem(error)?.code).toBe("Identity.NotFound")
  })
})

describe("linkUserInputSchema", () => {
  it("tira os espaços das pontas, como a API exige", () => {
    expect(
      linkUserInputSchema.parse({
        subject: "  abc  ",
        userName: " Ana ",
        userEmail: " ana@example.com ",
      })
    ).toEqual({
      subject: "abc",
      userName: "Ana",
      userEmail: "ana@example.com",
    })
  })

  it.each([
    "admin@localhost",
    "maria@empresa",
    "joão@empresa.com.br",
    "user@sub_dominio.com",
  ])("aceita o e-mail %s, como o EmailAddress() da API", (userEmail) => {
    expect(
      linkUserInputSchema.safeParse({ subject: "a", userName: "A", userEmail })
        .success
    ).toBe(true)
  })

  it.each(["ana", "@empresa.com", "ana@", "ana@b@c"])(
    "recusa o e-mail %s, como o EmailAddress() da API",
    (userEmail) => {
      expect(
        linkUserInputSchema.safeParse({
          subject: "a",
          userName: "A",
          userEmail,
        }).success
      ).toBe(false)
    }
  )

  it.each([
    ["NUL", "a\u0000b"],
    ["tab no meio", "a\tb"],
    ["quebra de linha no meio", "a\nb"],
    ["retorno de carro no meio", "a\rb"],
    ["DEL", "a\u007Fb"],
    ["controle C1", "a\u0085b"],
    ["último controle C1", "a\u009Fb"],
    ["surrogate alto solto", "a\uD83Db"],
    ["surrogate baixo solto", "a\uDE00b"],
    ["surrogate alto no fim", "ab\uD83D"],
    ["U+FFFE", "a\uFFFEb"],
    ["U+FFFF", "a\uFFFFb"],
  ])("recusa %s em cada campo, como o IsStorable da API", (_, text) => {
    const result = linkUserInputSchema.safeParse({
      subject: text,
      userName: text,
      userEmail: `${text}@example.com`,
    })

    expect(result.success).toBe(false)
    expect(
      result.error?.issues.map((issue) => [issue.path[0], issue.message])
    ).toEqual([
      [
        "subject",
        "Há caracteres que não podem ser gravados, como a tabulação.",
      ],
      [
        "userName",
        "Há caracteres que não podem ser gravados, como a tabulação.",
      ],
      [
        "userEmail",
        "Há caracteres que não podem ser gravados, como a tabulação.",
      ],
    ])
  })

  it.each([
    ["acento e cedilha", "Conceição Araújo"],
    ["emoji", "Ana 😀"],
    ["emoji com modificador", "Ana 👍🏽"],
    ["U+00A0, logo depois dos controles C1", "a\u00A0b"],
    ["U+0020, logo depois dos controles C0", "a b"],
    ["U+FFFD", "a�b"],
  ])("aceita %s, como o IsStorable da API", (_, text) => {
    expect(
      linkUserInputSchema.safeParse({
        subject: text,
        userName: text,
        userEmail: `${text.replaceAll(" ", "")}@example.com`,
      }).success
    ).toBe(true)
  })

  it("tab e quebra de linha nas pontas saem com o aparo e não chegam à API", () => {
    expect(
      linkUserInputSchema.parse({
        subject: "\tabc\n",
        userName: "Ana\r\n",
        userEmail: "\tana@example.com",
      })
    ).toEqual({ subject: "abc", userName: "Ana", userEmail: "ana@example.com" })
  })

  it("recusa os limites da API com mensagem em português", () => {
    const result = linkUserInputSchema.safeParse({
      subject: "a".repeat(256),
      userName: "",
      userEmail: "ana",
    })

    expect(result.success).toBe(false)
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      "Use no máximo 255 caracteres.",
      "Informe o nome.",
      "Informe um e-mail válido.",
    ])
  })
})
