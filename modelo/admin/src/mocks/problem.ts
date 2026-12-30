import { HttpResponse } from "msw"
import { apiBaseUrl } from "@/shared/api/client"

export const apiUrl = (path: string) => new URL(path, apiBaseUrl).href

/* O ProblemDetails que a API responde na falha (docs/padroes/back.md, "Erros e mensagens"), com o `type` urn:problem:<code>. */
export function problem(
  status: number,
  body: {
    title: string
    code?: string
    detail?: string
    field?: string
    errors?: Record<string, string[]>
  }
) {
  const type = body.code ? `urn:problem:${body.code}` : undefined
  return HttpResponse.json(
    { type, status, ...body },
    { status, headers: { "Content-Type": "application/problem+json" } }
  )
}

/* O que o BFF responde quando a sessão dele acabou. */
export const unauthorized = () =>
  HttpResponse.json(
    { status: 401, title: "Sua sessão terminou. Entre de novo." },
    {
      status: 401,
      headers: {
        "Content-Type": "application/problem+json",
        "x-login-required": "true",
      },
    }
  )
