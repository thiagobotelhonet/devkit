import { describe, expect, it, vi } from "vitest"
import { proxyToApi } from "../api-proxy.server"
import { inMemorySessionStore } from "../auth-session-store.server"

const offline =
  "Não foi possível conectar ao servidor. Tente de novo em instantes."

function configureAuth() {
  vi.stubEnv("KEYCLOAK_ISSUER", "http://identity.test/realms/devkit-produto")
  vi.stubEnv("KEYCLOAK_CLIENT_ID", "devkit-produto-web")
  vi.stubEnv("KEYCLOAK_CLIENT_SECRET", "segredo-de-teste")
  vi.stubEnv("APP_ORIGIN", "http://app.test")
  vi.stubEnv("API_URL", "http://api.interna.test")
  // Vazio por padrão, para o teste não depender do ambiente de quem roda.
  vi.stubEnv("TRUSTED_PROXY_IP", "")
}

function signedInSession() {
  return inMemorySessionStore.createSession({
    subject: "pessoa-1",
    name: "Ana Souza",
    email: "ana@devkit-produto.test",
    accessToken: "token-de-acesso",
    accessTokenExpiresAt: Date.now() + 5 * 60 * 1000,
    refreshToken: "token-de-renovacao",
    expiresAt: Date.now() + 30 * 60 * 1000,
  })
}

function sentHeaders(fetchApi: { mock: { calls: unknown[][] } }) {
  const [, init] = fetchApi.mock.calls[0] as [URL, RequestInit]
  return new Headers(init.headers)
}

describe("proxyToApi", () => {
  it("leva a chamada à API com o token da sessão, sem os cookies do navegador", async () => {
    configureAuth()
    const session = await signedInSession()
    const fetchApi = vi.fn(async () => Response.json({ id: "pessoa-1" }))
    vi.stubGlobal("fetch", fetchApi)

    const response = await proxyToApi(
      new Request("http://app.test/api/v1/identity/users/me?campos=nome", {
        headers: {
          cookie: `devkit-produto-session=${session.id}; tema=escuro`,
          "x-tenant-id": "0192f0c4-0000-7000-8000-000000000001",
        },
      }),
      "v1/identity/users/me"
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ id: "pessoa-1" })

    const [target, init] = fetchApi.mock.calls[0] as unknown as [
      URL,
      RequestInit,
    ]
    const headers = new Headers(init.headers)
    expect(target.href).toBe(
      "http://api.interna.test/api/v1/identity/users/me?campos=nome"
    )
    expect(headers.get("authorization")).toBe("Bearer token-de-acesso")
    expect(headers.get("cookie")).toBeNull()
    expect(headers.get("x-tenant-id")).toBe(
      "0192f0c4-0000-7000-8000-000000000001"
    )
  })

  it.each([
    ["sem dizer nada", undefined],
    ["pedindo para guardar", "public, max-age=3600"],
  ])(
    "a resposta da API %s não fica guardada no navegador",
    async (_, cacheControl) => {
      configureAuth()
      const session = await signedInSession()
      vi.stubGlobal(
        "fetch",
        vi.fn(async () =>
          Response.json(
            { items: [{ userName: "Ana Lima" }] },
            { headers: cacheControl ? { "cache-control": cacheControl } : {} }
          )
        )
      )

      const response = await proxyToApi(
        new Request("http://app.test/api/v1/identity/users", {
          headers: { cookie: `devkit-produto-session=${session.id}` },
        }),
        "v1/identity/users"
      )

      expect(response.status).toBe(200)
      expect(response.headers.get("cache-control")).toBe("no-store")
    }
  )

  it("sem sessão, responde 401 pedindo o login e não chama a API", async () => {
    configureAuth()
    const fetchApi = vi.fn()
    vi.stubGlobal("fetch", fetchApi)

    const response = await proxyToApi(
      new Request("http://app.test/api/v1/pedidos"),
      "v1/pedidos"
    )

    expect(response.status).toBe(401)
    expect(response.headers.get("x-login-required")).toBe("true")
    expect(fetchApi).not.toHaveBeenCalled()
  })

  it("recusa gravação vinda de outra origem, mesmo com sessão", async () => {
    configureAuth()
    const session = await signedInSession()
    const fetchApi = vi.fn()
    vi.stubGlobal("fetch", fetchApi)

    const response = await proxyToApi(
      new Request("http://app.test/api/v1/pedidos", {
        method: "POST",
        headers: {
          origin: "http://outro.test",
          cookie: `devkit-produto-session=${session.id}`,
        },
        body: "{}",
      }),
      "v1/pedidos"
    )

    expect(response.status).toBe(403)
    expect(fetchApi).not.toHaveBeenCalled()
  })

  describe("tamanho do envio", () => {
    async function send(bytes: number, chunked: boolean) {
      configureAuth()
      const session = await signedInSession()
      const fetchApi = vi.fn(async () => new Response(null, { status: 204 }))
      vi.stubGlobal("fetch", fetchApi)
      const body = new Uint8Array(bytes)
      const response = await proxyToApi(
        new Request("http://app.test/api/v1/identity/users", {
          method: "POST",
          headers: {
            cookie: `devkit-produto-session=${session.id}`,
            origin: "http://app.test",
            ...(!chunked && { "content-length": String(bytes) }),
          },
          // Em partes, o tamanho não vem declarado: só a contagem segura.
          body: chunked ? new Blob([body]).stream() : body,
          duplex: "half",
        } as RequestInit),
        "v1/identity/users"
      )
      return { response, fetchApi }
    }

    it.each([false, true])(
      "acima de 1 MB, recusa sem chamar a API (em partes: %s)",
      async (chunked) => {
        const { response, fetchApi } = await send(1024 * 1024 + 1, chunked)

        expect(response.status).toBe(413)
        expect((await response.json()).detail).toBe(
          "O que você enviou passa do limite de 1 MB."
        )
        expect(fetchApi).not.toHaveBeenCalled()
      }
    )

    it.each([false, true])(
      "com 1 MB exato, leva tudo à API (em partes: %s)",
      async (chunked) => {
        const { response, fetchApi } = await send(1024 * 1024, chunked)

        expect(response.status).toBe(204)
        const [, init] = fetchApi.mock.calls[0] as unknown as [URL, RequestInit]
        expect((init.body as ArrayBuffer).byteLength).toBe(1024 * 1024)
      }
    )
  })

  it("leva à API o endereço de quem chamou, lido no servidor", async () => {
    configureAuth()
    const session = await signedInSession()
    const fetchApi = vi.fn(async () => Response.json({}))
    vi.stubGlobal("fetch", fetchApi)

    await proxyToApi(
      new Request("http://app.test/api/v1/identity/users/me", {
        headers: { cookie: `devkit-produto-session=${session.id}` },
      }),
      "v1/identity/users/me",
      "192.168.0.50"
    )

    const headers = sentHeaders(fetchApi)
    expect(headers.get("x-forwarded-for")).toBe("192.168.0.50")
  })

  it("ignora o endereço que o navegador envia e manda o do servidor", async () => {
    configureAuth()
    const session = await signedInSession()
    const fetchApi = vi.fn(async () => Response.json({}))
    vi.stubGlobal("fetch", fetchApi)

    await proxyToApi(
      new Request("http://app.test/api/v1/identity/users/me", {
        headers: {
          cookie: `devkit-produto-session=${session.id}`,
          "x-forwarded-for": "9.9.9.9",
          "x-forwarded-host": "falso.test",
          forwarded: "for=9.9.9.9",
        },
      }),
      "v1/identity/users/me",
      "192.168.0.50"
    )

    const headers = sentHeaders(fetchApi)
    expect(headers.get("x-forwarded-for")).toBe("192.168.0.50")
    expect([...headers.values()].join(" ")).not.toContain("9.9.9.9")
    expect(headers.get("x-forwarded-host")).toBeNull()
    expect(headers.get("forwarded")).toBeNull()
  })

  describe("atrás do proxy da borda (TRUSTED_PROXY_IP)", () => {
    const edgeProxy = "172.30.43.2"

    async function sentAddress(connectionIp: string, xForwardedFor: string) {
      const session = await signedInSession()
      const fetchApi = vi.fn(async () => Response.json({}))
      vi.stubGlobal("fetch", fetchApi)

      await proxyToApi(
        new Request("http://app.test/api/v1/identity/users/me", {
          headers: {
            cookie: `devkit-produto-session=${session.id}`,
            "x-forwarded-for": xForwardedFor,
          },
        }),
        "v1/identity/users/me",
        connectionIp
      )

      return sentHeaders(fetchApi).get("x-forwarded-for")
    }

    it("conexão vinda do proxy leva à API o endereço que ele gravou", async () => {
      configureAuth()
      vi.stubEnv("TRUSTED_PROXY_IP", edgeProxy)

      expect(await sentAddress(edgeProxy, "203.0.113.7")).toBe("203.0.113.7")
    })

    it("conexão vinda de outro endereço leva o da conexão, e não o forjado", async () => {
      configureAuth()
      vi.stubEnv("TRUSTED_PROXY_IP", edgeProxy)

      expect(await sentAddress("198.51.100.20", "203.0.113.7")).toBe(
        "198.51.100.20"
      )
    })

    it("sem TRUSTED_PROXY_IP, vale o endereço da conexão, como antes", async () => {
      configureAuth()

      expect(await sentAddress(edgeProxy, "203.0.113.7")).toBe(edgeProxy)
    })

    // Configuração inválida é tratada como sessão terminada: a guarda vai ao
    // login, que mostra "Não foi possível entrar" (RN-AUT-30).
    it("TRUSTED_PROXY_IP que não é um endereço recusa a configuração", async () => {
      configureAuth()
      vi.stubEnv("TRUSTED_PROXY_IP", "ingress")
      vi.spyOn(console, "error").mockImplementation(() => {})
      const fetchApi = vi.fn()
      vi.stubGlobal("fetch", fetchApi)

      const response = await proxyToApi(
        new Request("http://app.test/api/v1/pedidos"),
        "v1/pedidos",
        edgeProxy
      )

      expect(response.status).toBe(401)
      expect(response.headers.get("x-login-required")).toBe("true")
      expect(fetchApi).not.toHaveBeenCalled()
    })

    it("sem uma variável do login, responde sessão terminada, sem o nome da variável", async () => {
      configureAuth()
      vi.stubEnv("KEYCLOAK_CLIENT_ID", "")
      const logged = vi.spyOn(console, "error").mockImplementation(() => {})
      const fetchApi = vi.fn()
      vi.stubGlobal("fetch", fetchApi)

      const response = await proxyToApi(
        new Request("http://app.test/api/v1/identity/users/me"),
        "v1/identity/users/me"
      )

      expect(response.status).toBe(401)
      expect(response.headers.get("x-login-required")).toBe("true")
      expect(await response.text()).not.toMatch(/KEYCLOAK|\.env|Keycloak/)
      expect(fetchApi).not.toHaveBeenCalled()
      expect(String(logged.mock.calls[0]?.[0])).toContain("KEYCLOAK_CLIENT_ID")
    })
  })

  it("sem endereço, a chamada segue sem o cabeçalho e funciona", async () => {
    configureAuth()
    const session = await signedInSession()
    const fetchApi = vi.fn(async () => Response.json({ id: "pessoa-1" }))
    vi.stubGlobal("fetch", fetchApi)

    const response = await proxyToApi(
      new Request("http://app.test/api/v1/identity/users/me", {
        headers: { cookie: `devkit-produto-session=${session.id}` },
      }),
      "v1/identity/users/me"
    )

    expect(response.status).toBe(200)
    expect(sentHeaders(fetchApi).get("x-forwarded-for")).toBeNull()
  })

  it("endereço vazio também não escreve o cabeçalho", async () => {
    configureAuth()
    const session = await signedInSession()
    const fetchApi = vi.fn(async () => Response.json({}))
    vi.stubGlobal("fetch", fetchApi)

    await proxyToApi(
      new Request("http://app.test/api/v1/identity/users/me", {
        headers: { cookie: `devkit-produto-session=${session.id}` },
      }),
      "v1/identity/users/me",
      ""
    )

    expect(sentHeaders(fetchApi).get("x-forwarded-for")).toBeNull()
  })

  it("não registra o endereço de quem chamou quando a API falha", async () => {
    configureAuth()
    const session = await signedInSession()
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("conexão recusada")
      })
    )
    const logged = vi.spyOn(console, "error").mockImplementation(() => {})

    const response = await proxyToApi(
      new Request("http://app.test/api/v1/identity/users/me", {
        headers: { cookie: `devkit-produto-session=${session.id}` },
      }),
      "v1/identity/users/me",
      "192.168.0.50"
    )

    expect(response.status).toBe(502)
    expect(logged).toHaveBeenCalled()
    expect(JSON.stringify(logged.mock.calls)).not.toContain("192.168.0.50")
  })

  // Sem detail, o app mostra o texto genérico; o corpo não cita a API para quem
  // lê a rede.
  it("com a API sem resposta, responde sem detail e sem citar a API", async () => {
    configureAuth()
    const session = await signedInSession()
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("conexão recusada")
      })
    )
    vi.spyOn(console, "error").mockImplementation(() => {})

    const response = await proxyToApi(
      new Request("http://app.test/api/v1/identity/users/me", {
        headers: { cookie: `devkit-produto-session=${session.id}` },
      }),
      "v1/identity/users/me"
    )

    expect(response.status).toBe(502)
    const body = await response.json()
    expect(body.detail).toBeUndefined()
    expect(body.code).toBeUndefined()
    expect(JSON.stringify(body)).not.toMatch(/\bAPI\b|conexão recusada/)
  })

  // A gravação pode ter chegado à API antes de a conexão cair; pedir para
  // tentar de novo poderia duplicar o registro.
  it("numa gravação sem resposta da API, responde como gravação não confirmada", async () => {
    configureAuth()
    const session = await signedInSession()
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed", {
          cause: Object.assign(new Error("other side closed"), {
            code: "UND_ERR_SOCKET",
          }),
        })
      })
    )
    vi.spyOn(console, "error").mockImplementation(() => {})

    const response = await proxyToApi(
      new Request("http://app.test/api/v1/organization/groups", {
        method: "POST",
        headers: {
          cookie: `devkit-produto-session=${session.id}`,
          origin: "http://app.test",
          "content-type": "application/json",
        },
        body: JSON.stringify({ name: "Loja Sul" }),
      }),
      "v1/organization/groups"
    )

    expect(response.status).toBe(502)
    const body = await response.json()
    expect(body.code).toBe("CommitOutcomeUnknown")
    expect(JSON.stringify(body)).not.toMatch(/\bAPI\b|other side closed/)
  })

  // A conexão recusada e o nome que não resolve acontecem antes de a chamada
  // sair: nada foi gravado, e mandar conferir o dado seria procurar o que não
  // existe.
  it.each([
    "ECONNREFUSED",
    "ENOTFOUND",
    "EAI_AGAIN",
    "EHOSTUNREACH",
    "ENETUNREACH",
    "UND_ERR_CONNECT_TIMEOUT",
    "ERR_TLS_CERT_ALTNAME_INVALID",
    "CERT_HAS_EXPIRED",
  ])(
    "numa gravação que nem saiu (%s), responde sem o código de não confirmada",
    async (code) => {
      configureAuth()
      const session = await signedInSession()
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => {
          throw new TypeError("fetch failed", {
            cause: Object.assign(new Error("connect failed"), { code }),
          })
        })
      )
      vi.spyOn(console, "error").mockImplementation(() => {})

      const response = await proxyToApi(
        new Request("http://app.test/api/v1/organization/groups", {
          method: "POST",
          headers: {
            cookie: `devkit-produto-session=${session.id}`,
            origin: "http://app.test",
          },
          body: "{}",
        }),
        "v1/organization/groups"
      )

      expect(response.status).toBe(502)
      const body = await response.json()
      expect(body.code).toBeUndefined()
      expect(body.detail).toBe(offline)
    }
  )

  // Com a API fora, o navegador ainda alcança o BFF, então o BFF diz que a
  // conexão falhou.
  it("numa leitura com a API fora do ar, responde com o texto de falha de conexão", async () => {
    configureAuth()
    const session = await signedInSession()
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed", {
          cause: Object.assign(new Error("connect ECONNREFUSED"), {
            code: "ECONNREFUSED",
          }),
        })
      })
    )
    vi.spyOn(console, "error").mockImplementation(() => {})

    const response = await proxyToApi(
      new Request("http://app.test/api/v1/identity/users/me", {
        headers: { cookie: `devkit-produto-session=${session.id}` },
      }),
      "v1/identity/users/me"
    )

    expect(response.status).toBe(502)
    const body = await response.json()
    expect(body.detail).toBe(offline)
    expect(JSON.stringify(body)).not.toMatch(/\bAPI\b|ECONNREFUSED/)
  })

  // Uma falha deixa o endereço, o corpo e o e-mail da sessão fora do log: o
  // proxy registra só a mensagem do erro (`loggableError`).
  it.each([
    ["GET", "leitura do convite", ""],
    ["POST", "aceite", "/accept"],
  ])(
    "não registra o endereço, o convite nem o e-mail quando a %s (%s) falha",
    async (method, _, action) => {
      configureAuth()
      const session = await signedInSession()
      const invitationId = "0199e3a2-1a2b-7c3d-8e4f-5a6b7c8d9e0f"
      const path = `v1/organization/companies/0199e3a1-7c2b-7d4e-9f00-3c1d2b4a5e6f/invitations/${invitationId}${action}`
      vi.stubGlobal(
        "fetch",
        vi.fn(async (target: URL) => {
          throw new TypeError("fetch failed", {
            cause: { code: "ECONNREFUSED", address: target.href },
          })
        })
      )
      const logged = vi.spyOn(console, "error").mockImplementation(() => {})

      const response = await proxyToApi(
        new Request(`http://app.test/api/${path}`, {
          method,
          headers: {
            cookie: `devkit-produto-session=${session.id}`,
            origin: "http://app.test",
          },
          body:
            method === "POST"
              ? JSON.stringify({ email: "ana@devkit-produto.test" })
              : null,
        }),
        path,
        "192.168.0.50"
      )

      expect(response.status).toBe(502)
      expect(logged).toHaveBeenCalled()
      const log = JSON.stringify(logged.mock.calls)
      for (const secret of [
        invitationId,
        "/invitations/",
        "ana@devkit-produto.test",
        "192.168.0.50",
      ]) {
        expect(log).not.toContain(secret)
      }
    }
  )
})
