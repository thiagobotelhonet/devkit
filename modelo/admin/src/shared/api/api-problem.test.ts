import { TimeoutError } from "ky"
import { HttpResponse, http } from "msw"
import { setupServer } from "msw/node"
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"
import { readApiProblem } from "@/shared/api/api-problem"
import { api, apiBaseUrl, errorMessage } from "@/shared/api/client"

const server = setupServer()
const usersUrl = new URL("identity/users", apiBaseUrl).href

beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

async function failedRequest(
  status: number,
  body: unknown,
  contentType = "application/problem+json"
) {
  server.use(
    http.post(
      usersUrl,
      () =>
        new HttpResponse(
          typeof body === "string" ? body : JSON.stringify(body),
          { status, headers: { "Content-Type": contentType } }
        )
    )
  )
  return api
    .post("identity/users")
    .json()
    .catch((error: unknown) => error)
}

describe("readApiProblem", () => {
  it("lê a situação, o código do motivo e a mensagem de um conflito", async () => {
    const error = await failedRequest(409, {
      type: "https://tools.ietf.org/html/rfc9110#section-15.5.10",
      title: "Conflito",
      status: 409,
      detail: "Identidade já vinculada.",
      code: "Identity.AlreadyLinked",
    })

    expect(readApiProblem(error)).toEqual({
      status: 409,
      code: "Identity.AlreadyLinked",
      title: "Conflito",
      detail: "Identidade já vinculada.",
      fieldErrors: {},
    })
  })

  it("devolve os erros de cada campo com o nome que o formulário usa", async () => {
    const error = await failedRequest(400, {
      title: "Requisição inválida",
      status: 400,
      code: "Validation",
      errors: {
        UserEmail: ["'User Email' é um endereço de email válido."],
        "Address.ZipCode": ["'Zip Code' deve ser informado."],
        "Contacts[0].Name": ["'Name' deve ser informado."],
      },
    })

    expect(readApiProblem(error)?.fieldErrors).toEqual({
      userEmail: ["'User Email' é um endereço de email válido."],
      "address.zipCode": ["'Zip Code' deve ser informado."],
      "contacts[0].name": ["'Name' deve ser informado."],
    })
  })

  it("põe a recusa de uma regra no campo que a causou", async () => {
    const error = await failedRequest(409, {
      title: "Conflito",
      status: 409,
      code: "Identity.AlreadyLinked",
      detail: "Identidade já vinculada.",
      field: "subject",
    })

    expect(readApiProblem(error)?.fieldErrors).toEqual({
      subject: ["Identidade já vinculada."],
    })
  })

  it("guarda o código de rastreio que a API devolveu no corpo", async () => {
    const error = await failedRequest(500, {
      title: "Erro interno",
      status: 500,
      traceId: "00-689fa9f4e26adb7de126e4435b89b1f4-1c2d3e4f5a6b7c8d-01",
    })

    expect(readApiProblem(error)?.traceId).toBe(
      "00-689fa9f4e26adb7de126e4435b89b1f4-1c2d3e4f5a6b7c8d-01"
    )
  })

  it("fica só com a situação quando o corpo não é o formato de erro da API", async () => {
    const error = await failedRequest(
      502,
      "<html>Bad Gateway</html>",
      "text/html"
    )

    expect(readApiProblem(error)).toEqual({ status: 502, fieldErrors: {} })
  })

  it("não lê nada de um erro que não veio de uma resposta da API", () => {
    expect(readApiProblem(new TypeError("Failed to fetch"))).toBeUndefined()
  })
})

const readFailure =
  "Tente de novo em instantes. Se continuar, fale com o suporte."
const actionFailure =
  "Não foi possível concluir a ação. Tente de novo em instantes."
const connectionFailure =
  "Não foi possível conectar ao servidor. Verifique sua conexão."

describe("errorMessage", () => {
  it("mostra o detail quando a API o manda", async () => {
    const error = await failedRequest(409, {
      title: "Conflito",
      status: 409,
      detail: "Identidade já vinculada.",
      code: "Identity.AlreadyLinked",
    })

    expect(errorMessage(error, "action")).toBe("Identidade já vinculada.")
  })

  it("sem detail, mostra o title", async () => {
    const error = await failedRequest(404, {
      title: "Usuário não encontrado.",
      status: 404,
    })

    expect(errorMessage(error, "read")).toBe("Usuário não encontrado.")
  })

  // A falha do servidor mostra a mensagem da RN-AUT-32 pelo tipo da
  // operação, e não o texto que veio na resposta.
  it("no erro inesperado, mostra a mensagem do tipo e o código que o suporte procura", async () => {
    const error = await failedRequest(500, {
      title: "Erro interno",
      status: 500,
      detail: "Ocorreu um erro inesperado. Informe o traceId ao suporte.",
      code: "UnexpectedError",
      traceId: "689fa9f4e26adb7de126e4435b89b1f4",
    })

    expect(errorMessage(error, "read")).toBe(
      `${readFailure} Código para o suporte: 689fa9f4e26adb7de126e4435b89b1f4.`
    )
    expect(errorMessage(error, "action")).toBe(
      `${actionFailure} Código para o suporte: 689fa9f4e26adb7de126e4435b89b1f4.`
    )
  })

  it.each([
    [502, { title: "Serviço indisponível", status: 502 }],
    [
      502,
      {
        title: "Serviço indisponível",
        status: 502,
        detail:
          "Não foi possível conectar ao servidor. Tente de novo em instantes.",
      },
    ],
    [503, { title: "Indisponível", status: 503 }],
    [504, { title: "Tempo esgotado", status: 504 }],
  ])(
    "a falha %i do servidor mostra a mensagem de leitura ou de ação",
    async (status, body) => {
      const error = await failedRequest(status, body)

      expect(errorMessage(error, "read")).toBe(readFailure)
      expect(errorMessage(error, "action")).toBe(actionFailure)
    }
  )

  it.each([503, 502])(
    "pede para conferir antes de repetir quando a gravação pode ter acontecido (%i)",
    async (status) => {
      const error = await failedRequest(status, {
        title: "Resultado da gravação desconhecido",
        status,
        detail: "Tente novamente.",
        code: "CommitOutcomeUnknown",
      })

      expect(errorMessage(error, "action")).toMatch(
        /Confira .* antes de tentar de novo/
      )
    }
  )

  it("401 sem corpo vira sessão expirada", async () => {
    const error = await failedRequest(401, "", "text/plain")

    expect(errorMessage(error, "read")).toBe(
      "Sua sessão expirou. Entre novamente."
    )
  })

  it("falha de rede não é confundida com resposta da API", () => {
    expect(errorMessage(new TypeError("Failed to fetch"), "read")).toBe(
      connectionFailure
    )
    expect(errorMessage(new TypeError("Failed to fetch"), "action")).toBe(
      connectionFailure
    )
  })

  it("tempo esgotado no navegador fica com a mensagem de conexão", () => {
    const error = new TimeoutError(new Request("http://app.test/api/v1/x"))

    expect(errorMessage(error, "read")).toBe(connectionFailure)
  })
})
