import { beforeEach, describe, expect, it, vi } from "vitest"

// O fluxo chama o openid-client como namespace, então o vi.stubGlobal não o
// alcança. Só o que a renovação consome é simulado aqui. O
// api-proxy.server.test.ts fica sem estas simulações: ele nunca chega à
// renovação.
const provider = vi.hoisted(() => ({
  refreshTokenGrant: vi.fn(),
  refused: class ResponseBodyError extends Error {},
}))

vi.mock("../auth-oidc.server", () => ({
  getOidcConfiguration: async () => ({ serverMetadata: () => ({}) }),
}))

vi.mock("openid-client", () => ({
  refreshTokenGrant: provider.refreshTokenGrant,
  ResponseBodyError: provider.refused,
}))

const { proxyToApi } = await import("../api-proxy.server")
const { inMemorySessionStore } = await import("../auth-session-store.server")

const OLD_TOKEN = "token-recusado"
const NEW_TOKEN = "token-renovado"

function configureAuth() {
  vi.stubEnv("KEYCLOAK_ISSUER", "http://identity.test/realms/devkit-produto")
  vi.stubEnv("KEYCLOAK_CLIENT_ID", "devkit-produto-web")
  vi.stubEnv("KEYCLOAK_CLIENT_SECRET", "segredo-de-teste")
  vi.stubEnv("APP_ORIGIN", "http://app.test")
  vi.stubEnv("API_URL", "http://api.interna.test")
}

function signedInSession() {
  return inMemorySessionStore.createSession({
    subject: "pessoa-1",
    name: "Ana Souza",
    email: "ana@devkit-produto.test",
    accessToken: OLD_TOKEN,
    accessTokenExpiresAt: Date.now() + 5 * 60 * 1000,
    refreshToken: "token-de-renovacao",
    expiresAt: Date.now() + 30 * 60 * 1000,
  })
}

/** O que o Keycloak responde quando a renovação dá certo. */
function renewedTokens() {
  return {
    access_token: NEW_TOKEN,
    refresh_token: "token-de-renovacao-2",
    id_token: "token-de-identidade",
    refresh_expires_in: 1800,
    expiresIn: () => 300,
  }
}

function unauthorized() {
  return Response.json(
    { type: "about:blank", title: "Não autenticado", status: 401 },
    { status: 401 }
  )
}

function readRequest(fetchApi: ReturnType<typeof vi.fn>, call: number) {
  const [target, init] = fetchApi.mock.calls[call] as [URL, RequestInit]
  return { target, init, headers: new Headers(init.headers) }
}

function getRequest(session: { id: string }, path = "v1/pedidos") {
  return new Request(`http://app.test/api/${path}`, {
    headers: { cookie: `devkit-produto-session=${session.id}` },
  })
}

describe("o proxy diante de um 401 da API", () => {
  beforeEach(() => {
    configureAuth()
    provider.refreshTokenGrant.mockReset()
  })

  it("renova o token e repete a chamada, respondendo o dado", async () => {
    const session = await signedInSession()
    provider.refreshTokenGrant.mockResolvedValue(renewedTokens())
    const fetchApi = vi
      .fn()
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(Response.json({ itens: [] }))
    vi.stubGlobal("fetch", fetchApi)

    const response = await proxyToApi(getRequest(session), "v1/pedidos")

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ itens: [] })
    expect(response.headers.get("x-login-required")).toBeNull()
    expect(fetchApi).toHaveBeenCalledTimes(2)
    expect(readRequest(fetchApi, 0).headers.get("authorization")).toBe(
      `Bearer ${OLD_TOKEN}`
    )
    expect(readRequest(fetchApi, 1).headers.get("authorization")).toBe(
      `Bearer ${NEW_TOKEN}`
    )
  })

  it("repete a escrita com o mesmo método, corpo e cabeçalhos", async () => {
    const session = await signedInSession()
    provider.refreshTokenGrant.mockResolvedValue(renewedTokens())
    const fetchApi = vi
      .fn()
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(Response.json({ id: "pedido-1" }, { status: 201 }))
    vi.stubGlobal("fetch", fetchApi)

    const response = await proxyToApi(
      new Request("http://app.test/api/v1/pedidos", {
        method: "POST",
        headers: {
          cookie: `devkit-produto-session=${session.id}`,
          origin: "http://app.test",
          "content-type": "application/json",
          "x-tenant-id": "0192f0c4-0000-7000-8000-000000000001",
        },
        body: JSON.stringify({ descricao: "Carga de cimento" }),
      }),
      "v1/pedidos"
    )

    expect(response.status).toBe(201)
    expect(fetchApi).toHaveBeenCalledTimes(2)

    const first = readRequest(fetchApi, 0)
    const second = readRequest(fetchApi, 1)
    expect(second.init.method).toBe("POST")
    expect(second.target.href).toBe(first.target.href)
    expect(second.headers.get("content-type")).toBe("application/json")
    expect(second.headers.get("x-tenant-id")).toBe(
      "0192f0c4-0000-7000-8000-000000000001"
    )
    expect(new TextDecoder().decode(second.init.body as ArrayBuffer)).toBe(
      JSON.stringify({ descricao: "Carga de cimento" })
    )
  })

  it("recusada a renovação, pede o login e não chama a API de novo", async () => {
    const session = await signedInSession()
    provider.refreshTokenGrant.mockRejectedValue(
      new provider.refused("sessão encerrada")
    )
    const fetchApi = vi.fn().mockResolvedValue(unauthorized())
    vi.stubGlobal("fetch", fetchApi)

    const response = await proxyToApi(getRequest(session), "v1/pedidos")

    expect(response.status).toBe(401)
    expect(response.headers.get("x-login-required")).toBe("true")
    expect(response.headers.get("set-cookie")).toContain(
      "devkit-produto-session="
    )
    expect(fetchApi).toHaveBeenCalledTimes(1)
  })

  it("401 que persiste depois da repetição chega como resposta da API", async () => {
    const session = await signedInSession()
    provider.refreshTokenGrant.mockResolvedValue(renewedTokens())
    // Uma resposta nova por chamada: o corpo de uma Response só se lê uma vez.
    const fetchApi = vi.fn(async () => unauthorized())
    vi.stubGlobal("fetch", fetchApi)

    const response = await proxyToApi(getRequest(session), "v1/pedidos")

    expect(response.status).toBe(401)
    expect(response.headers.get("x-login-required")).toBeNull()
    expect(await response.json()).toEqual({
      type: "about:blank",
      title: "Não autenticado",
      status: 401,
    })
    expect(fetchApi).toHaveBeenCalledTimes(2)
  })

  // Uma conta sem vínculo local ativo também não tem acesso com outro token;
  // renovar só giraria o refresh token.
  it("401 de conta sem acesso volta como veio, sem renovar", async () => {
    const session = await signedInSession()
    const notActive = {
      type: "about:blank",
      title: "Conta sem acesso.",
      status: 401,
      code: "Identity.LocalAccountNotActive",
    }
    const fetchApi = vi.fn(async () =>
      Response.json(notActive, {
        status: 401,
        headers: { "content-type": "application/problem+json" },
      })
    )
    vi.stubGlobal("fetch", fetchApi)

    const response = await proxyToApi(getRequest(session), "v1/pedidos")

    expect(response.status).toBe(401)
    expect(response.headers.get("x-login-required")).toBeNull()
    expect(await response.json()).toEqual(notActive)
    expect(provider.refreshTokenGrant).not.toHaveBeenCalled()
    expect(fetchApi).toHaveBeenCalledTimes(1)
  })

  it("provedor fora do ar na renovação responde 502, sem levar ao login", async () => {
    const session = await signedInSession()
    provider.refreshTokenGrant.mockRejectedValue(new Error("conexão recusada"))
    const fetchApi = vi.fn().mockResolvedValue(unauthorized())
    vi.stubGlobal("fetch", fetchApi)

    const response = await proxyToApi(getRequest(session), "v1/pedidos")

    expect(response.status).toBe(502)
    expect(response.headers.get("x-login-required")).toBeNull()
    expect(fetchApi).toHaveBeenCalledTimes(1)
  })

  it("token já renovado por outra chamada é reaproveitado, sem renovar de novo", async () => {
    const session = await signedInSession()
    // Outra chamada renova enquanto esta está no ar: a sessão guardada passa a
    // ter o token novo antes de o 401 desta voltar.
    const fetchApi = vi.fn(async (_target: URL, init: RequestInit) => {
      const token = new Headers(init.headers).get("authorization")
      if (token === `Bearer ${NEW_TOKEN}`) return Response.json({ itens: [] })
      await inMemorySessionStore.saveSession({
        ...session,
        accessToken: NEW_TOKEN,
      })
      return unauthorized()
    })
    vi.stubGlobal("fetch", fetchApi)

    const response = await proxyToApi(getRequest(session), "v1/pedidos")

    expect(response.status).toBe(200)
    expect(provider.refreshTokenGrant).not.toHaveBeenCalled()
    expect(fetchApi).toHaveBeenCalledTimes(2)
  })

  it("duas chamadas com 401 ao mesmo tempo renovam uma única vez", async () => {
    const session = await signedInSession()
    provider.refreshTokenGrant.mockImplementation(
      async () => new Promise((resolve) => resolve(renewedTokens()))
    )
    const fetchApi = vi.fn(async (_target: URL, init: RequestInit) => {
      const token = new Headers(init.headers).get("authorization")
      return token === `Bearer ${NEW_TOKEN}`
        ? Response.json({ itens: [] })
        : unauthorized()
    })
    vi.stubGlobal("fetch", fetchApi)

    const [first, second] = await Promise.all([
      proxyToApi(getRequest(session), "v1/pedidos"),
      proxyToApi(getRequest(session), "v1/pedidos"),
    ])

    expect(first.status).toBe(200)
    expect(second.status).toBe(200)
    expect(provider.refreshTokenGrant).toHaveBeenCalledTimes(1)
  })

  // Que a renovação não gire um refresh token que outra chamada já girou é
  // provado em auth-flow.server.test.ts, onde a consulta à sessão guardada se
  // exercita direto, sem depender da ordem das chamadas internas do proxy.

  it("cancela o corpo da primeira resposta quando a renovação lança", async () => {
    const session = await signedInSession()
    provider.refreshTokenGrant.mockRejectedValue(new Error("conexão recusada"))
    const cancel = vi.fn(async () => {})
    const refused = unauthorized()
    Object.defineProperty(refused, "body", {
      value: { cancel },
      configurable: true,
    })
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => refused)
    )

    const response = await proxyToApi(getRequest(session), "v1/pedidos")

    expect(response.status).toBe(502)
    expect(cancel).toHaveBeenCalledTimes(1)
  })

  it("não registra token, corpo nem autorização em log", async () => {
    const session = await signedInSession()
    provider.refreshTokenGrant.mockRejectedValue(new Error("conexão recusada"))
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(unauthorized()))
    const logged: unknown[] = []
    vi.stubGlobal(
      "console",
      { ...console, error: (...args: unknown[]) => logged.push(...args) } //
    )

    await proxyToApi(getRequest(session), "v1/pedidos")

    const text = logged.map(String).join("\n")
    expect(text).not.toContain(OLD_TOKEN)
    expect(text).not.toContain("Bearer")
    expect(text).not.toContain("authorization")
    expect(text).not.toContain("token-de-renovacao")
  })
})
