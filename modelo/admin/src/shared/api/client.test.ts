import { HttpResponse, http } from "msw"
import { setupServer } from "msw/node"
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest"
import { z } from "zod"
import {
  accessRevokedEvent,
  apiBaseUrl,
  handlesUnauthorized,
  isLoginRequiredError,
  requestJson,
  sessionExpiredEvent,
} from "@/shared/api/client"

const itemsUrl = new URL("items", apiBaseUrl).href
const itemsSchema = z.object({ items: z.array(z.string()) })
const server = setupServer()
const expired = vi.fn()
const revoked = vi.fn()

beforeAll(() => {
  server.listen({ onUnhandledFrame: "error" })
  window.addEventListener(sessionExpiredEvent, expired)
  window.addEventListener(accessRevokedEvent, revoked)
})
afterEach(() => {
  server.resetHandlers()
  expired.mockClear()
  revoked.mockClear()
})
afterAll(() => {
  server.close()
  window.removeEventListener(sessionExpiredEvent, expired)
  window.removeEventListener(accessRevokedEvent, revoked)
})

function answerWith(status: number, headers?: HeadersInit) {
  const authorization = vi.fn()
  server.use(
    http.get(itemsUrl, ({ request }) => {
      authorization(request.headers.get("Authorization"))
      return status === 200
        ? HttpResponse.json({ items: [] })
        : new HttpResponse(null, { status, headers })
    })
  )
  return authorization
}

it("o navegador não envia token: quem põe o Authorization é o BFF", async () => {
  const authorization = answerWith(200)

  await requestJson(itemsSchema, "items")

  expect(authorization).toHaveBeenCalledWith(null)
})

it("401 do BFF, de sessão encerrada, dispara app:session-expired", async () => {
  answerWith(401, { "x-login-required": "true" })

  await expect(requestJson(itemsSchema, "items")).rejects.toThrow()

  expect(expired).toHaveBeenCalledTimes(1)
  expect(revoked).not.toHaveBeenCalled()
})

it("401 da API, com a sessão viva, é acesso retirado", async () => {
  answerWith(401)

  await expect(requestJson(itemsSchema, "items")).rejects.toThrow()

  expect(revoked).toHaveBeenCalledTimes(1)
  expect(expired).not.toHaveBeenCalled()
})

it("401 de quem trata o próprio 401 não derruba a sessão", async () => {
  answerWith(401, { "x-login-required": "true" })

  await expect(
    requestJson(itemsSchema, "items", { context: handlesUnauthorized })
  ).rejects.toThrow()

  expect(expired).not.toHaveBeenCalled()
  expect(revoked).not.toHaveBeenCalled()
})

it("403 não derruba a sessão", async () => {
  answerWith(403)

  await expect(requestJson(itemsSchema, "items")).rejects.toThrow()

  expect(expired).not.toHaveBeenCalled()
  expect(revoked).not.toHaveBeenCalled()
})

it("isLoginRequiredError reconhece só o 401 do BFF de sessão terminada", async () => {
  async function failure(status: number, headers?: HeadersInit) {
    answerWith(status, headers)
    return requestJson(itemsSchema, "items").catch((error: unknown) => error)
  }

  expect(
    isLoginRequiredError(await failure(401, { "x-login-required": "true" }))
  ).toBe(true)
  expect(isLoginRequiredError(await failure(401))).toBe(false)
  expect(isLoginRequiredError(await failure(403))).toBe(false)
  expect(isLoginRequiredError(await failure(502))).toBe(false)
  expect(isLoginRequiredError(new TypeError("Failed to fetch"))).toBe(false)
})
