import { beforeEach, describe, expect, it, vi } from "vitest"
import type {
  AuthSession,
  AuthSessionStore,
  LoginAttempt,
} from "../auth-session-store.server"

// O fluxo chama o openid-client como namespace, então o vi.stubGlobal não o
// alcança. Só o que o fluxo consome é simulado aqui.
const oidc = vi.hoisted(() => ({
  getOidcConfiguration: vi.fn(async () => ({
    serverMetadata: () => ({
      end_session_endpoint:
        "http://identity.test/realms/devkit-produto/protocol/openid-connect/logout",
    }),
  })),
}))

vi.mock("../auth-oidc.server", () => oidc)

/**
 * A renovação é espiada, não só simulada: há caso que prova que ela nem chega a
 * ser chamada. A implementação fica aqui, e não na propriedade do módulo, para
 * que o `mockReset` de um `beforeEach` a devolva como está.
 */
const provider = vi.hoisted(() => ({
  randomState: vi.fn(() => "estado"),
  buildAuthorizationUrl: vi.fn(
    (_config: unknown, _parameters: Record<string, string>) =>
      new URL("http://identity.test/auth?code=1")
  ),
  refreshTokenGrant: vi.fn(async () => ({
    access_token: "token-de-acesso-renovado",
    refresh_token: "token-de-renovacao-2",
    id_token: "token-de-identidade",
    refresh_expires_in: 1800,
    expiresIn: () => 300,
    claims: () => ({
      sub: "pessoa-1",
      name: "Ana Souza",
      email: "ana@devkit-produto.test",
    }),
  })),
}))

vi.mock("openid-client", () => ({
  refreshTokenGrant: provider.refreshTokenGrant,
  randomPKCECodeVerifier: () => "verificador",
  randomState: provider.randomState,
  randomNonce: () => "nonce",
  calculatePKCECodeChallenge: async () => "desafio",
  buildAuthorizationUrl: provider.buildAuthorizationUrl,
  authorizationCodeGrant: async () => ({
    access_token: "token-de-acesso",
    refresh_token: "token-de-renovacao",
    id_token: "token-de-identidade",
    refresh_expires_in: 1800,
    expiresIn: () => 300,
    claims: () => ({
      sub: "pessoa-1",
      name: "Ana Souza",
      email: "ana@devkit-produto.test",
    }),
  }),
  ResponseBodyError: class ResponseBodyError extends Error {},
  customFetch: Symbol("customFetch"),
}))

/**
 * Um segundo store, que só existe aqui. Prova que o fluxo fala com o contrato:
 * nada no fluxo nem nas rotas de login muda para rodar contra ele.
 */
function recordingStore() {
  const sessions = new Map<string, AuthSession>()
  const attempts = new Map<string, LoginAttempt>()
  let ids = 0

  const store: AuthSessionStore = {
    async saveLoginAttempt(attempt) {
      ids++
      const saved = {
        ...attempt,
        id: `tentativa-${ids}`,
        expiresAt: Date.now() + 60_000,
      }
      attempts.set(saved.id, saved)
      return saved
    },
    async takeLoginAttempt(id) {
      if (!id) return undefined
      const attempt = attempts.get(id)
      attempts.delete(id)
      return attempt
    },
    async createSession(session) {
      ids++
      const created = { ...session, id: `sessao-${ids}` }
      sessions.set(created.id, created)
      return created
    },
    async findSession(id) {
      return id ? sessions.get(id) : undefined
    },
    async saveSession(session) {
      if (sessions.has(session.id)) sessions.set(session.id, session)
    },
    async deleteSession(id) {
      if (id) sessions.delete(id)
    },
    refreshOnce(_sessionId, refresh) {
      return refresh()
    },
  }

  return { store, sessions, attempts }
}

function configureAuth() {
  vi.stubEnv("KEYCLOAK_ISSUER", "http://identity.test/realms/devkit-produto")
  vi.stubEnv("KEYCLOAK_CLIENT_ID", "devkit-produto-web")
  vi.stubEnv("KEYCLOAK_CLIENT_SECRET", "segredo-de-teste")
  vi.stubEnv("APP_ORIGIN", "http://app.test")
  vi.stubEnv("API_URL", "http://api.interna.test")
}

function cookieValue(response: Response, name: string) {
  const header = response.headers.get("set-cookie") ?? ""
  return header.match(new RegExp(`${name}=([^;]*)`))?.[1]
}

describe("o fluxo de login contra uma segunda guarda de sessão", () => {
  beforeEach(() => {
    configureAuth()
  })

  it("entra, consulta a sessão e sai, sem tocar na implementação em memória", async () => {
    const { store, sessions } = recordingStore()
    const {
      startLogin,
      completeLogin,
      logout,
      sessionUser,
      storeSessionsWith,
    } = await import("../auth-flow.server")
    storeSessionsWith(store)

    const started = await startLogin(
      new Request("http://app.test/auth/login?returnTo=/pedidos")
    )
    const attemptId = cookieValue(started, "devkit-produto-login-estado")
    expect(attemptId).toBeTruthy()

    const completed = await completeLogin(
      new Request("http://app.test/auth/callback?code=1&state=estado", {
        headers: { cookie: `devkit-produto-login-estado=${attemptId}` },
      })
    )
    const sessionId = cookieValue(completed, "devkit-produto-session")
    expect(sessions.size).toBe(1)

    const who = await sessionUser(
      new Request("http://app.test/auth/session", {
        headers: { cookie: `devkit-produto-session=${sessionId}` },
      })
    )
    expect(await who.json()).toEqual({
      name: "Ana Souza",
      email: "ana@devkit-produto.test",
    })

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 204 }))
    )
    const left = await logout(
      new Request("http://app.test/auth/logout", {
        method: "POST",
        headers: {
          origin: "http://app.test",
          cookie: `devkit-produto-session=${sessionId}`,
        },
      })
    )
    expect(left.status).toBe(303)
    expect(left.headers.get("location")).toBe(
      "http://app.test/auth/login?prompt=login"
    )
    expect(sessions.size).toBe(0)
    vi.unstubAllGlobals()
  })
})

describe("a renovação da sessão", () => {
  beforeEach(() => {
    configureAuth()
    provider.refreshTokenGrant.mockReset()
  })

  /**
   * A renovação consulta a sessão guardada antes de girar o refresh token, e
   * essa consulta é a primeira coisa dentro do `refreshOnce`. É o que impede
   * uma segunda rotação de um token que outra chamada já rotacionou, porque o
   * Keycloak recusa a rotação repetida e a recusa encerra a sessão.
   */
  it("não gira o refresh token quando outra chamada já renovou", async () => {
    const { store } = recordingStore()
    const { renewSession, storeSessionsWith } = await import(
      "../auth-flow.server"
    )
    storeSessionsWith(store)

    const stale = await store.createSession({
      subject: "pessoa-1",
      name: "Ana Souza",
      email: "ana@devkit-produto.test",
      accessToken: "token-recusado",
      accessTokenExpiresAt: Date.now() + 60_000,
      refreshToken: "token-de-renovacao",
      expiresAt: Date.now() + 30 * 60 * 1000,
    })
    await store.saveSession({ ...stale, accessToken: "token-renovado" })

    const renewed = await renewSession(stale)

    expect(renewed?.accessToken).toBe("token-renovado")
    expect(provider.refreshTokenGrant).not.toHaveBeenCalled()
  })

  /**
   * A sessão pode sumir enquanto esta chamada espera: saída em outra aba, ou
   * fim do prazo. A cópia que o chamador tem em mãos não a traz de volta, e
   * renovar com ela deixaria uma sessão encerrada render mais uma chamada.
   */
  it("não renova quando a sessão já não está guardada", async () => {
    const { store, sessions } = recordingStore()
    const { renewSession, storeSessionsWith } = await import(
      "../auth-flow.server"
    )
    storeSessionsWith(store)

    const encerrada = await store.createSession({
      subject: "pessoa-1",
      name: "Ana Souza",
      email: "ana@devkit-produto.test",
      accessToken: "token-recusado",
      accessTokenExpiresAt: Date.now() + 60_000,
      refreshToken: "token-de-renovacao",
      expiresAt: Date.now() + 30 * 60 * 1000,
    })
    sessions.delete(encerrada.id)

    const renewed = await renewSession(encerrada)

    expect(renewed).toBeUndefined()
    expect(provider.refreshTokenGrant).not.toHaveBeenCalled()
  })
})

describe("o pedido de login", () => {
  beforeEach(() => {
    configureAuth()
  })

  async function originOf(headers: HeadersInit, connectionIp: string) {
    const { startLogin, storeSessionsWith } = await import(
      "../auth-flow.server"
    )
    const { store, attempts } = recordingStore()
    storeSessionsWith(store)
    await startLogin(
      new Request("http://app.test/auth/login", { headers }),
      connectionIp
    )
    return [...attempts.values()][0]?.origin
  }

  it("a tentativa guarda a origem da conexão, e não o x-forwarded-for do navegador", async () => {
    expect(
      await originOf({ "x-forwarded-for": "198.51.100.9" }, "203.0.113.7")
    ).toBe("203.0.113.7")
  })

  it("atrás do proxy da borda, a origem é o endereço que o proxy gravou", async () => {
    vi.stubEnv("TRUSTED_PROXY_IP", "10.0.0.2")

    expect(
      await originOf({ "x-forwarded-for": "198.51.100.9" }, "10.0.0.2")
    ).toBe("198.51.100.9")
  })
})

// Duas abas mandadas ao login ao mesmo tempo têm cada uma a própria tentativa,
// e a que a pessoa usa entra.
describe("várias abas no login ao mesmo tempo", () => {
  beforeEach(() => {
    configureAuth()
  })

  it("a aba que começou primeiro ainda entra depois que outra começou", async () => {
    const { startLogin, completeLogin, storeSessionsWith } = await import(
      "../auth-flow.server"
    )
    storeSessionsWith(recordingStore().store)
    provider.randomState
      .mockReturnValueOnce("estado-a")
      .mockReturnValueOnce("estado-b")

    const first = await startLogin(
      new Request("http://app.test/auth/login?returnTo=/inicio")
    )
    const second = await startLogin(
      new Request("http://app.test/auth/login?returnTo=/manager")
    )
    const cookies = [
      `devkit-produto-login-estado-a=${cookieValue(first, "devkit-produto-login-estado-a")}`,
      `devkit-produto-login-estado-b=${cookieValue(second, "devkit-produto-login-estado-b")}`,
    ].join("; ")

    const completed = await completeLogin(
      new Request("http://app.test/auth/callback?code=1&state=estado-a", {
        headers: { cookie: cookies },
      })
    )

    expect(completed.headers.get("location")).toBe("http://app.test/inicio")
    expect(cookieValue(completed, "devkit-produto-session")).toBeTruthy()
  })

  it("state fora do formato não vira nome de cookie e recomeça o login", async () => {
    const { completeLogin, storeSessionsWith } = await import(
      "../auth-flow.server"
    )
    storeSessionsWith(recordingStore().store)

    const completed = await completeLogin(
      new Request(
        `http://app.test/auth/callback?code=1&state=${encodeURIComponent("a;Path=/")}`
      )
    )

    expect(completed.headers.get("location")).toBe("http://app.test/auth/login")
    expect(completed.headers.get("set-cookie")).toBeNull()
  })
})

// Uma falha de login não cita a configuração do servidor nem o provedor; o
// detalhe vai para o log do servidor.
describe("a falha do login", () => {
  const loginFailure =
    "Não foi possível entrar agora. Tente de novo em instantes."

  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {})
  })

  async function pageText(response: Response) {
    const html = await response.text()
    expect(html).not.toMatch(/Keycloak|\.env|configurad/i)
    return html
  }

  it("sem a configuração do login, a página diz que não foi possível entrar agora", async () => {
    const { startLogin, storeSessionsWith } = await import(
      "../auth-flow.server"
    )
    storeSessionsWith(recordingStore().store)

    const response = await startLogin(new Request("http://app.test/auth/login"))

    expect(response.status).toBe(500)
    expect(await pageText(response)).toContain(loginFailure)
  })

  it("com o provedor sem resposta, a página diz o mesmo", async () => {
    configureAuth()
    provider.buildAuthorizationUrl.mockImplementationOnce(() => {
      throw new TypeError("fetch failed")
    })
    const { startLogin, storeSessionsWith } = await import(
      "../auth-flow.server"
    )
    storeSessionsWith(recordingStore().store)

    const response = await startLogin(new Request("http://app.test/auth/login"))

    expect(response.status).toBe(502)
    const html = await pageText(response)
    expect(html).toContain(loginFailure)
    expect(html).not.toContain("fetch failed")
  })

  it("quando o provedor devolve a pessoa recusando o login, a página pede para voltar ao login", async () => {
    configureAuth()
    const { completeLogin, storeSessionsWith } = await import(
      "../auth-flow.server"
    )
    storeSessionsWith(recordingStore().store)

    const response = await completeLogin(
      new Request(
        "http://app.test/auth/callback?error=access_denied&state=estado"
      )
    )

    expect(await pageText(response)).toContain(
      "Não foi possível concluir o login. Volte ao login e tente de novo."
    )
  })

  // A sessão e a renovação são chamadas de quem já entrou: o texto do login não
  // cabe ali, e sem detail o front mostra o genérico do que a pessoa fazia.
  it("a sessão sem a configuração do login responde sessão terminada, sem detail", async () => {
    const { sessionUser, storeSessionsWith } = await import(
      "../auth-flow.server"
    )
    storeSessionsWith(recordingStore().store)

    const response = await sessionUser(new Request("http://app.test/auth/me"))

    expect(response.status).toBe(401)
    expect(response.headers.get("x-login-required")).toBe("true")
    const body = await response.json()
    expect(body.detail).toBeUndefined()
    expect(JSON.stringify(body)).not.toMatch(/Keycloak|configurad|KEYCLOAK/i)
  })

  it("a sessão com o provedor sem resposta também responde sem detail", async () => {
    configureAuth()
    const { sessionUser, storeSessionsWith } = await import(
      "../auth-flow.server"
    )
    storeSessionsWith({
      ...recordingStore().store,
      findSession: async () => {
        throw new TypeError("fetch failed")
      },
    })

    const response = await sessionUser(
      new Request("http://app.test/auth/me", {
        headers: { cookie: "devkit-produto-session=sessao-1" },
      })
    )

    expect(response.status).toBe(502)
    const body = await response.json()
    expect(body.detail).toBeUndefined()
    expect(JSON.stringify(body)).not.toMatch(/Keycloak|fetch failed|entrar/i)
  })

  it("a recusa do provedor no retorno vai para o log do servidor", async () => {
    configureAuth()
    const { completeLogin, storeSessionsWith } = await import(
      "../auth-flow.server"
    )
    storeSessionsWith(recordingStore().store)

    await completeLogin(
      new Request(
        "http://app.test/auth/callback?error=temporarily_unavailable&state=estado"
      )
    )

    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).toContain(
      "temporarily_unavailable"
    )
  })

  it("o código de erro fora do formato do OAuth não vai inteiro para o log", async () => {
    configureAuth()
    const { completeLogin, storeSessionsWith } = await import(
      "../auth-flow.server"
    )
    storeSessionsWith(recordingStore().store)
    const forged = `x\n[INFO] login ok ${"a".repeat(500)}`

    await completeLogin(
      new Request(
        `http://app.test/auth/callback?error=${encodeURIComponent(forged)}&state=estado`
      )
    )

    const logged = JSON.stringify(vi.mocked(console.error).mock.calls)
    expect(logged).not.toContain("login ok")
    expect(logged).not.toContain("aaaa")
  })

  it("o retorno recusado apaga o cookie da tentativa de login", async () => {
    configureAuth()
    const { completeLogin, storeSessionsWith } = await import(
      "../auth-flow.server"
    )
    storeSessionsWith(recordingStore().store)

    const response = await completeLogin(
      new Request(
        "http://app.test/auth/callback?error=access_denied&state=estado",
        { headers: { cookie: "devkit-produto-login-estado=tentativa-1" } }
      )
    )

    expect(response.headers.get("set-cookie")).toMatch(
      /devkit-produto-login-estado=;.*Max-Age=0/i
    )
  })

  // Se a sessão local sumisse antes, a nova tentativa não teria o token para
  // encerrar a sessão do provedor, e o próximo "Entrar" seria sem senha.
  it("a saída que não acha o provedor mantém a sessão para tentar de novo", async () => {
    configureAuth()
    const { logout, storeSessionsWith } = await import("../auth-flow.server")
    const { store, sessions } = recordingStore()
    storeSessionsWith(store)
    const session = await store.createSession({
      subject: "pessoa-1",
      name: "Ana Souza",
      email: "ana@devkit-produto.test",
      accessToken: "token-de-acesso",
      accessTokenExpiresAt: Date.now() + 60_000,
      refreshToken: "token-de-renovacao",
      expiresAt: Date.now() + 60_000,
    })
    oidc.getOidcConfiguration.mockRejectedValueOnce(
      new TypeError("fetch failed")
    )

    const response = await logout(
      new Request("http://app.test/auth/logout", {
        method: "POST",
        headers: {
          origin: "http://app.test",
          cookie: `devkit-produto-session=${session.id}`,
        },
      })
    )

    expect(response.status).toBe(502)
    expect(sessions.has(session.id)).toBe(true)
  })

  it("a saída que falha não diz que a pessoa não conseguiu entrar", async () => {
    configureAuth()
    const { logout, storeSessionsWith } = await import("../auth-flow.server")
    storeSessionsWith({
      ...recordingStore().store,
      findSession: async () => {
        throw new TypeError("fetch failed")
      },
    })

    const response = await logout(
      new Request("http://app.test/auth/logout", {
        method: "POST",
        headers: {
          origin: "http://app.test",
          cookie: "devkit-produto-session=s1",
        },
      })
    )

    expect(response.status).toBe(502)
    const html = await response.text()
    expect(html).toContain("Não foi possível sair")
    expect(html).toContain(
      "Não foi possível concluir a ação. Tente de novo em instantes."
    )
    expect(html).not.toMatch(/entrar|Keycloak|fetch failed/i)
    // Tentar de novo repete a saída. Um link para o login faria o provedor,
    // com a sessão dele ainda aberta, entrar de novo sem pedir a senha.
    expect(html).toMatch(/<form method="post" action="\/auth\/logout">/)
    expect(html).not.toContain('href="/auth/login"')
    expect(response.headers.get("set-cookie")).toBeNull()
  })
})

const keycloakLogout =
  "http://identity.test/realms/devkit-produto/protocol/openid-connect/logout"

function sessionFields(overrides: Partial<AuthSession> = {}) {
  return {
    subject: "pessoa-1",
    name: "Ana Souza",
    email: "ana@devkit-produto.test",
    accessToken: "token-de-acesso",
    accessTokenExpiresAt: Date.now() + 60_000,
    refreshToken: "token-de-renovacao",
    expiresAt: Date.now() + 30 * 60 * 1000,
    ...overrides,
  }
}

function logoutRequest(
  sessionId: string | undefined,
  { json = true, origin = "http://app.test" } = {}
) {
  const headers: Record<string, string> = { origin }
  if (sessionId) headers.cookie = `devkit-produto-session=${sessionId}`
  if (json) headers.accept = "application/json"
  return new Request("http://app.test/auth/logout", { method: "POST", headers })
}

// RN-AUT-25, RN-AUT-27 e RN-AUT-29: a sessão do Keycloak acaba pelo servidor,
// só a desta sessão, e a do Devkit Produto só sai depois.
describe("a saída pelo servidor", () => {
  const keycloak =
    vi.fn<(url: string | URL, init: RequestInit) => Promise<Response>>()

  beforeEach(() => {
    configureAuth()
    keycloak.mockReset()
    keycloak.mockImplementation(async () => new Response(null, { status: 204 }))
    vi.stubGlobal("fetch", keycloak)
    vi.spyOn(console, "error").mockImplementation(() => {})
    return () => vi.unstubAllGlobals()
  })

  async function setup(overrides: Partial<AuthSession> = {}) {
    const { logout, storeSessionsWith } = await import("../auth-flow.server")
    const recording = recordingStore()
    storeSessionsWith(recording.store)
    const session = await recording.store.createSession(
      sessionFields(overrides)
    )
    return { logout, session, ...recording }
  }

  it("encerra a sessão do Keycloak com o refresh token antes de apagar a do Devkit Produto", async () => {
    const { logout, session, sessions } = await setup()
    keycloak.mockImplementationOnce(async () => {
      expect(sessions.has(session.id)).toBe(true)
      return new Response(null, { status: 204 })
    })

    const response = await logout(logoutRequest(session.id))

    expect(response.status).toBe(204)
    expect(sessions.has(session.id)).toBe(false)
    expect(response.headers.get("set-cookie")).toMatch(
      /devkit-produto-session=;.*Max-Age=0/i
    )
    expect(keycloak).toHaveBeenCalledTimes(1)
    const [url, init] = keycloak.mock.calls[0]
    expect(String(url)).toBe(keycloakLogout)
    expect(init.method).toBe("POST")
    const body = new URLSearchParams(String(init.body))
    expect(body.get("client_id")).toBe("devkit-produto-web")
    expect(body.get("client_secret")).toBe("segredo-de-teste")
    expect(body.get("refresh_token")).toBe("token-de-renovacao")
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })

  it("o formulário de Tentar de novo vai para a página de entrada", async () => {
    const { logout, session } = await setup()

    const response = await logout(logoutRequest(session.id, { json: false }))

    expect(response.status).toBe(303)
    expect(response.headers.get("location")).toBe(
      "http://app.test/auth/login?prompt=login"
    )
  })

  it("a sessão do Keycloak que já tinha acabado conta como saída", async () => {
    const { logout, session, sessions } = await setup()
    keycloak.mockImplementationOnce(async () =>
      Response.json({ error: "invalid_grant" }, { status: 400 })
    )

    const response = await logout(logoutRequest(session.id))

    expect(response.status).toBe(204)
    expect(sessions.has(session.id)).toBe(false)
  })

  it("a sessão sem refresh token sai só do Devkit Produto", async () => {
    const { logout, session, sessions } = await setup({
      refreshToken: undefined,
    })

    const response = await logout(logoutRequest(session.id))

    expect(response.status).toBe(204)
    expect(sessions.has(session.id)).toBe(false)
    expect(keycloak).not.toHaveBeenCalled()
  })

  it("sem sessão, responde como saída", async () => {
    const { logout } = await setup()

    const response = await logout(logoutRequest(undefined))

    expect(response.status).toBe(204)
    expect(keycloak).not.toHaveBeenCalled()
  })

  it("de outra origem, recusa sem tocar em nada", async () => {
    const { logout, session, sessions } = await setup()

    const response = await logout(
      logoutRequest(session.id, { origin: "http://outro.test" })
    )

    expect(response.status).toBe(403)
    expect(sessions.has(session.id)).toBe(true)
    expect(keycloak).not.toHaveBeenCalled()
  })

  // Girar o refresh token duas vezes encerra a sessão no Keycloak: a saída usa
  // o token que a renovação pendente deixou.
  it("espera a renovação pendente e sai com o refresh token girado", async () => {
    const { logout, renewSession, storeSessionsWith } = await import(
      "../auth-flow.server"
    )
    const { createInMemorySessionStore, emptyAuthStoreMaps } = await import(
      "../auth-session-store.server"
    )
    const store = createInMemorySessionStore(emptyAuthStoreMaps())
    storeSessionsWith(store)
    const session = await store.createSession(
      sessionFields({ accessTokenExpiresAt: Date.now() - 1 })
    )
    let finishRefresh: () => void = () => {}
    provider.refreshTokenGrant.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishRefresh = () =>
            resolve({
              access_token: "token-de-acesso-renovado",
              refresh_token: "token-de-renovacao-2",
              id_token: "token-de-identidade",
              refresh_expires_in: 1800,
              expiresIn: () => 300,
              claims: () => ({ sub: "pessoa-1" }),
            } as never)
        })
    )

    const renewing = renewSession(session)
    await new Promise((resolve) => setTimeout(resolve, 0))
    const leaving = logout(logoutRequest(session.id))
    await new Promise((resolve) => setTimeout(resolve, 0))
    finishRefresh()
    await renewing
    const response = await leaving

    expect(response.status).toBe(204)
    expect(keycloak).toHaveBeenCalledTimes(1)
    const body = new URLSearchParams(String(keycloak.mock.calls[0][1].body))
    expect(body.get("refresh_token")).toBe("token-de-renovacao-2")
    expect(await store.findSession(session.id)).toBeUndefined()
  })

  it.each([
    [
      "o Keycloak responde 503",
      async () => new Response(null, { status: 503 }),
    ],
    [
      "o Keycloak está fora do ar",
      async (): Promise<Response> => {
        throw new TypeError("fetch failed")
      },
    ],
    [
      "o Keycloak passa de 5 segundos",
      async (): Promise<Response> => {
        throw new DOMException("The operation was aborted", "TimeoutError")
      },
    ],
  ])(
    "quando %s, a sessão continua e o app recebe Auth.SignOutFailed",
    async (_, answer) => {
      const { logout, session, sessions } = await setup()
      keycloak.mockImplementationOnce(answer)

      const response = await logout(logoutRequest(session.id))

      expect(response.status).toBe(502)
      expect(await response.json()).toMatchObject({
        code: "Auth.SignOutFailed",
      })
      expect(response.headers.get("set-cookie")).toBeNull()
      expect(sessions.has(session.id)).toBe(true)
    }
  )

  it("no formulário, a falha mostra a página Não foi possível sair, sem detalhe técnico", async () => {
    const { logout, session, sessions } = await setup()
    keycloak.mockImplementationOnce(async () => {
      throw new TypeError("fetch failed")
    })

    const response = await logout(logoutRequest(session.id, { json: false }))

    expect(response.status).toBe(502)
    const html = await response.text()
    expect(html).toContain("Não foi possível sair")
    expect(html).toContain(
      "Não foi possível concluir a ação. Tente de novo em instantes."
    )
    expect(html).toMatch(/<form method="post" action="\/auth\/logout">/)
    expect(html).not.toMatch(/Keycloak|fetch failed/i)
    expect(sessions.has(session.id)).toBe(true)
  })
})

// RN-AUT-26: as outras abas pedem a senha de novo. Só `login` passa: `none`
// entraria sem perguntar, e qualquer outro valor não é do Devkit Produto.
describe("o prompt do login", () => {
  beforeEach(() => {
    configureAuth()
    provider.buildAuthorizationUrl.mockClear()
  })

  async function promptSent(search: string) {
    const { startLogin, storeSessionsWith } = await import(
      "../auth-flow.server"
    )
    storeSessionsWith(recordingStore().store)
    await startLogin(new Request(`http://app.test/auth/login${search}`))
    return provider.buildAuthorizationUrl.mock.calls[0][1].prompt
  }

  it("repassa prompt=login ao Keycloak", async () => {
    expect(await promptSent("?returnTo=/usuarios&prompt=login")).toBe("login")
  })

  it.each(["?prompt=none", "?prompt=consent", "?prompt=", ""])(
    "não repassa '%s'",
    async (search) => {
      expect(await promptSent(search)).toBeUndefined()
    }
  )
})

// RN-AUT-21 com o relógio do Keycloak: 30 minutos depois da última renovação,
// 8 horas depois do login. O Keycloak simulado devolve o refresh_expires_in
// que ele daria, e cada chamada da tela passa pelo `currentSession`.
describe("a duração da sessão", () => {
  const minute = 60 * 1000
  const at = (time: string) => new Date(`2026-11-26T${time}:00-03:00`).getTime()
  const loginAt = at("09:00")
  let keycloakDown = false

  beforeEach(() => {
    configureAuth()
    keycloakDown = false
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(loginAt)
    provider.refreshTokenGrant.mockReset()
    provider.refreshTokenGrant.mockImplementation(async () => {
      if (keycloakDown) throw new TypeError("fetch failed")
      const remaining = Math.min(
        30 * 60,
        8 * 60 * 60 - (Date.now() - loginAt) / 1000
      )
      return {
        access_token: `token-${Date.now()}`,
        refresh_token: `renovacao-${Date.now()}`,
        id_token: "token-de-identidade",
        refresh_expires_in: remaining,
        expiresIn: () => 300,
        claims: () => ({ sub: "pessoa-1" }),
      } as never
    })
    return () => vi.useRealTimers()
  })

  async function signedIn() {
    const { currentSession, storeSessionsWith } = await import(
      "../auth-flow.server"
    )
    const { createInMemorySessionStore, emptyAuthStoreMaps } = await import(
      "../auth-session-store.server"
    )
    const store = createInMemorySessionStore(emptyAuthStoreMaps())
    storeSessionsWith(store)
    const session = await store.createSession(
      sessionFields({
        accessTokenExpiresAt: loginAt + 5 * minute,
        expiresAt: loginAt + 30 * minute,
      })
    )
    /** Uma chamada da tela no instante dado: abrir uma tela, voltar para a aba. */
    return async (time: number) => {
      vi.setSystemTime(time)
      return currentSession(
        new Request("http://app.test/api/v1/identity/users", {
          headers: { cookie: `devkit-produto-session=${session.id}` },
        })
      )
    }
  }

  /** Uso a cada `step` minutos, do login até `until`, sempre com sessão. */
  async function callEvery(
    callAt: (time: number) => Promise<unknown>,
    step: number,
    until: number
  ) {
    for (let time = loginAt; time <= until; time += step * minute)
      expect(await callAt(time)).toBeDefined()
  }

  it("último uso às 13:00: às 13:25 a sessão continua", async () => {
    const callAt = await signedIn()
    await callEvery(callAt, 20, at("13:00"))

    expect(await callAt(at("13:25"))).toBeDefined()
  })

  it("último uso às 13:00: às 13:31 a sessão já terminou", async () => {
    const callAt = await signedIn()
    await callEvery(callAt, 20, at("13:00"))

    expect(await callAt(at("13:31"))).toBeUndefined()
  })

  it("voltar para a aba às 13:20 conta como uso, e às 13:45 a sessão continua (RN-AUT-21)", async () => {
    const callAt = await signedIn()
    await callEvery(callAt, 20, at("13:00"))

    expect(await callAt(at("13:20"))).toBeDefined()
    expect(await callAt(at("13:45"))).toBeDefined()
  })

  it("com uso sem parar, a sessão continua às 16:59 e termina às 17:01", async () => {
    const callAt = await signedIn()
    await callEvery(callAt, 10, at("16:50"))

    expect(await callAt(at("16:59"))).toBeDefined()
    expect(await callAt(at("17:01"))).toBeUndefined()
  })

  it("com o Keycloak fora do ar, o uso não estende a sessão (RN-AUT-32)", async () => {
    const callAt = await signedIn()
    await callEvery(callAt, 10, at("10:00"))
    keycloakDown = true

    for (const time of ["10:10", "10:20"])
      await expect(callAt(at(time))).rejects.toThrow("fetch failed")
    keycloakDown = false

    expect(await callAt(at("10:46"))).toBeUndefined()
  })

  it("a renovação recusada pelo Keycloak apaga a sessão (conta desativada, RN-AUT-24)", async () => {
    const { ResponseBodyError } = await import("openid-client")
    const callAt = await signedIn()
    provider.refreshTokenGrant.mockRejectedValueOnce(
      new ResponseBodyError("invalid_grant", {} as never)
    )

    expect(await callAt(at("09:06"))).toBeUndefined()
    provider.refreshTokenGrant.mockClear()
    expect(await callAt(at("09:07"))).toBeUndefined()
    expect(provider.refreshTokenGrant).not.toHaveBeenCalled()
  })
})

// RN-AUT-29: o servidor responde a falha antes de o navegador desistir, aos 5 segundos.
describe("o prazo da saída pelo servidor", () => {
  beforeEach(() => {
    configureAuth()
    vi.spyOn(console, "error").mockImplementation(() => {})
    return () => vi.unstubAllGlobals()
  })

  it("com o Keycloak parado sem responder, responde Auth.SignOutFailed antes de 5 segundos e mantém a sessão", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise<Response>((_, reject) => {
            init.signal?.addEventListener("abort", () =>
              reject(new DOMException("aborted", "TimeoutError"))
            )
          })
      )
    )
    const { logout, storeSessionsWith } = await import("../auth-flow.server")
    const { store, sessions } = recordingStore()
    storeSessionsWith(store)
    const session = await store.createSession(sessionFields())
    const started = Date.now()

    const response = await logout(logoutRequest(session.id))

    expect(response.status).toBe(502)
    expect(Date.now() - started).toBeLessThan(4_800)
    expect(sessions.has(session.id)).toBe(true)
  }, 10_000)
})

// A renovação que chega durante
// uma saída que falha não vira "sessão terminada", e a sessão fica (RN-AUT-29).
describe("a renovação durante a saída", () => {
  beforeEach(() => {
    configureAuth()
    vi.spyOn(console, "error").mockImplementation(() => {})
    return () => vi.unstubAllGlobals()
  })

  async function inMemory() {
    const flow = await import("../auth-flow.server")
    const { createInMemorySessionStore, emptyAuthStoreMaps } = await import(
      "../auth-session-store.server"
    )
    const store = createInMemorySessionStore(emptyAuthStoreMaps())
    flow.storeSessionsWith(store)
    const session = await store.createSession(
      sessionFields({ accessTokenExpiresAt: Date.now() - 1 })
    )
    return { ...flow, store, session }
  }

  it("com o Keycloak fora do ar, a chamada da outra aba recebe a falha, não o fim da sessão, e o cookie fica", async () => {
    let failKeycloak: () => void = () => {}
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise<Response>((_, reject) => {
            failKeycloak = () => reject(new TypeError("fetch failed"))
          })
      )
    )
    const { logout, sessionUser, store, session } = await inMemory()
    const cookie = { cookie: `devkit-produto-session=${session.id}` }

    const leaving = logout(logoutRequest(session.id))
    await new Promise((resolve) => setTimeout(resolve, 0))
    const otherTab = sessionUser(
      new Request("http://app.test/auth/session", { headers: cookie })
    )
    await new Promise((resolve) => setTimeout(resolve, 0))
    failKeycloak()

    expect((await leaving).status).toBe(502)
    const other = await otherTab
    expect(other.status).toBe(502)
    expect(other.headers.get("set-cookie")).toBeNull()
    expect(await store.findSession(session.id)).toBeDefined()
  })

  // A saída que passou do prazo não apaga a sessão depois de a
  // pessoa já ter visto "Não foi possível sair".
  it("a saída que passa do prazo não apaga a sessão depois de responder a falha", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] })
    try {
      let answerKeycloak: () => void = () => {}
      vi.stubGlobal(
        "fetch",
        vi.fn(
          () =>
            new Promise<Response>((resolve) => {
              answerKeycloak = () =>
                resolve(new Response(null, { status: 204 }))
            })
        )
      )
      const { logout, store, session } = await inMemory()

      const leaving = logout(logoutRequest(session.id))
      await vi.advanceTimersByTimeAsync(4_100)
      expect((await leaving).status).toBe(502)
      answerKeycloak()
      await vi.advanceTimersByTimeAsync(10)

      expect(await store.findSession(session.id)).toBeDefined()
    } finally {
      vi.useRealTimers()
    }
  })
})
