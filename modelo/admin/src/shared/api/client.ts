import ky, { HTTPError } from "ky"
import { z } from "zod"
import { readApiProblem } from "./api-problem"

const configuredUrl = import.meta.env.VITE_API_URL || "/api/v1/"
/* A casca da SPA é pré-renderizada no Node, onde ainda não há window. */
const pageOrigin =
  typeof window === "undefined" ? "http://localhost" : window.location.origin
export const apiBaseUrl = new URL(
  configuredUrl.endsWith("/") ? configuredUrl : `${configuredUrl}/`,
  pageOrigin
).href
export const sessionExpiredEvent = "app:session-expired"
export const accessRevokedEvent = "app:access-revoked"

/* O BFF responde 401 com este cabeçalho quando a sessão dele acabou. */
export function isLoginRequired(response: Response) {
  return response.headers.get("x-login-required") === "true"
}

/* Para a chamada que lê o próprio 401 em vez de encerrar a sessão. */
export const handlesUnauthorized = { handlesUnauthorized: true } as const

/* Mesma origem: o BFF acrescenta o token no caminho até a API (SEG-01). */
export const api = ky.create({
  baseUrl: apiBaseUrl,
  timeout: 15_000,
  retry: 0,
  hooks: {
    afterResponse: [
      ({ response, options }) => {
        if (
          response.status !== 401 ||
          options.context.handlesUnauthorized === true
        )
          return
        window.dispatchEvent(
          new Event(
            isLoginRequired(response) ? sessionExpiredEvent : accessRevokedEvent
          )
        )
      },
    ],
  },
})

export async function requestJson<T>(
  schema: z.ZodType<T>,
  url: string,
  options?: Parameters<typeof api>[1]
): Promise<T> {
  return schema.parse(await api(url, options).json())
}

export function isHttpError(error: unknown, status: number) {
  return error instanceof HTTPError && error.response.status === status
}

export function isRetryableError(error: unknown) {
  if (error instanceof z.ZodError) return false
  return !(error instanceof HTTPError) || error.response.status >= 500
}

/* O 401 do BFF de sessão terminada: a página já está saindo para o login, sem mensagem (RN-AUT-22). */
export function isLoginRequiredError(error: unknown) {
  return (
    error instanceof HTTPError &&
    error.response.status === 401 &&
    isLoginRequired(error.response)
  )
}

/* Leitura é abrir uma tela ou trocar de página; ação é salvar ou desativar. */
export type FailureKind = "read" | "action"

/* As mensagens da RN-AUT-32, para toda falha do servidor. */
export const serverFailureMessage: Record<FailureKind, string> = {
  read: "Tente de novo em instantes. Se continuar, fale com o suporte.",
  action: "Não foi possível concluir a ação. Tente de novo em instantes.",
}

export function errorMessage(error: unknown, kind: FailureKind): string {
  const problem = readApiProblem(error)
  if (problem) {
    /* A API responde 503 e o BFF 502 quando a gravação pode ter acontecido. */
    if (problem.status >= 500 && problem.code === "CommitOutcomeUnknown")
      return "Não foi possível confirmar se a gravação aconteceu. Confira os dados antes de tentar de novo."
    if (problem.status >= 500)
      return problem.traceId
        ? `${serverFailureMessage[kind]} Código para o suporte: ${problem.traceId}.`
        : serverFailureMessage[kind]
    const text = problem.detail || problem.title
    if (text) return text
    if (problem.status === 401) return "Sua sessão expirou. Entre novamente."
    if (problem.status === 403) return "Você não tem acesso a esta ação."
    return "Não foi possível concluir a solicitação. Tente novamente."
  }
  if (error instanceof z.ZodError)
    return "O servidor retornou dados em um formato inesperado."
  return "Não foi possível conectar ao servidor. Verifique sua conexão."
}
