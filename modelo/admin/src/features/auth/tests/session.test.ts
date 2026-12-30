import { QueryClient } from "@tanstack/react-query"
import { HTTPError } from "ky"
import { HttpResponse, http } from "msw"
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  it,
  vi,
} from "vitest"
import { z } from "zod"
import { resetMockAuth, signInMockUser } from "@/mocks/auth-client"
import { mockUser } from "@/mocks/identity-users"
import { server } from "@/mocks/node"
import { apiBaseUrl, sessionExpiredEvent } from "@/shared/api/client"
import { sessionQueryOptions } from "../api/auth.queries"

const meUrl = new URL("identity/users/me", apiBaseUrl).href

beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
beforeEach(resetMockAuth)
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

function fetchSession() {
  return new QueryClient().fetchQuery(sessionQueryOptions())
}

it("sem sessão no BFF, o 401 com x-login-required é sessão encerrada", async () => {
  await expect(fetchSession()).resolves.toEqual({ status: "signed-out" })
})

it("com sessão no BFF, lê o /me pelo proxy", async () => {
  signInMockUser()

  await expect(fetchSession()).resolves.toEqual({
    status: "signed-in",
    user: mockUser,
  })
})

it("401 da API no /me é conta sem acesso, não sessão expirada", async () => {
  signInMockUser()
  server.use(http.get(meUrl, () => new HttpResponse(null, { status: 401 })))
  const expired = vi.fn()
  window.addEventListener(sessionExpiredEvent, expired)

  await expect(fetchSession()).resolves.toEqual({ status: "no-access" })
  expect(expired).not.toHaveBeenCalled()

  window.removeEventListener(sessionExpiredEvent, expired)
})

it("outra falha do /me aparece como erro, sem nova tentativa", async () => {
  signInMockUser()
  const calls = vi.fn()
  server.use(
    http.get(meUrl, () => {
      calls()
      return HttpResponse.json(
        { title: "Erro interno", status: 500 },
        { status: 500 }
      )
    })
  )

  await expect(fetchSession()).rejects.toBeInstanceOf(HTTPError)
  expect(calls).toHaveBeenCalledTimes(1)
})

it("resposta do /me fora do contrato é erro", async () => {
  signInMockUser()
  server.use(http.get(meUrl, () => HttpResponse.json({ id: "x" })))

  await expect(fetchSession()).rejects.toBeInstanceOf(z.ZodError)
})
