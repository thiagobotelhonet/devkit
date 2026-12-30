import { describe, expect, it } from "vitest"
import {
  apiTarget,
  callerAddress,
  forwardedRequestHeaders,
  forwardedResponseHeaders,
  isSameOriginRequest,
  loggableError,
  loginAttemptOrigin,
  maxReturnToLength,
  sanitizeReturnTo,
} from "../auth-utils.server"

describe("loginAttemptOrigin", () => {
  it("o IPv4 é a própria origem, inclusive escrito como IPv6", () => {
    expect(loginAttemptOrigin("203.0.113.7")).toBe("203.0.113.7")
    expect(loginAttemptOrigin("::ffff:203.0.113.7")).toBe("203.0.113.7")
    expect(loginAttemptOrigin("::ffff:cb00:7107")).toBe("203.0.113.7")
    expect(loginAttemptOrigin("0:0:0:0:0:ffff:203.0.113.7")).toBe("203.0.113.7")
  })

  it("endereços IPv6 do mesmo bloco /64 têm a mesma origem", () => {
    const origin = loginAttemptOrigin("2001:db8:1:2:aaaa:bbbb:cccc:dddd")

    expect(origin).toBe("2001:db8:1:2::/64")
    expect(loginAttemptOrigin("2001:DB8:1:2::9")).toBe(origin)
    expect(loginAttemptOrigin("2001:db8:1:3::9")).not.toBe(origin)
  })

  it("o identificador de interface não separa o endereço da origem dele", () => {
    expect(loginAttemptOrigin("::ffff:203.0.113.7%eth0")).toBe("203.0.113.7")
    expect(loginAttemptOrigin("fe80::1:2%eth0")).toBe("fe80:0:0:0::/64")
  })

  it("sem endereço válido, a origem é a comum", () => {
    expect(loginAttemptOrigin(undefined)).toBe("unknown")
    expect(loginAttemptOrigin("não é IP")).toBe("unknown")
  })
})

describe("sanitizeReturnTo", () => {
  it("mantém o caminho do app, com a busca e a âncora", () => {
    expect(sanitizeReturnTo("/pedidos?pagina=2#topo")).toBe(
      "/pedidos?pagina=2#topo"
    )
  })

  it("recusa endereço de outro site, inclusive disfarçado", () => {
    expect(sanitizeReturnTo("https://outro.test/pedidos")).toBe("/")
    expect(sanitizeReturnTo("//outro.test/pedidos")).toBe("/")
    expect(sanitizeReturnTo("/\\outro.test")).toBe("/")
  })

  it("não volta para as rotas do próprio login", () => {
    expect(sanitizeReturnTo("/auth/login")).toBe("/")
    expect(sanitizeReturnTo("/login?manual=true")).toBe("/")
  })

  it("sem endereço, volta para a raiz", () => {
    expect(sanitizeReturnTo(null)).toBe("/")
  })

  it("endereço acima do tamanho máximo volta para a raiz", () => {
    const atLimit = `/pedidos?q=${"a".repeat(maxReturnToLength - 11)}`
    expect(atLimit).toHaveLength(maxReturnToLength)

    expect(sanitizeReturnTo(atLimit)).toBe(atLimit)
    expect(sanitizeReturnTo(`${atLimit}a`)).toBe("/")
  })

  it("endereço que cresce ao ser normalizado também respeita o tamanho máximo", () => {
    const spaces = `/pedidos?q=${" ".repeat(maxReturnToLength - 12)}x`
    expect(spaces).toHaveLength(maxReturnToLength)

    expect(sanitizeReturnTo(spaces)).toBe("/")
  })
})

describe("isSameOriginRequest", () => {
  const appOrigin = "http://app.test"

  it("aceita a origem do app e recusa outra", () => {
    const fromApp = new Request(`${appOrigin}/api/x`, {
      method: "POST",
      headers: { origin: appOrigin },
    })
    const fromElsewhere = new Request(`${appOrigin}/api/x`, {
      method: "POST",
      headers: { origin: "http://outro.test" },
    })

    expect(isSameOriginRequest(fromApp, appOrigin)).toBe(true)
    expect(isSameOriginRequest(fromElsewhere, appOrigin)).toBe(false)
  })

  it("sem Origin, aceita só o que o navegador marca como mesma origem", () => {
    const sameOrigin = new Request(`${appOrigin}/api/x`, {
      method: "POST",
      headers: { "sec-fetch-site": "same-origin" },
    })
    const unknown = new Request(`${appOrigin}/api/x`, { method: "POST" })

    expect(isSameOriginRequest(sameOrigin, appOrigin)).toBe(true)
    expect(isSameOriginRequest(unknown, appOrigin)).toBe(false)
  })
})

describe("apiTarget", () => {
  const apiUrl = new URL("http://api.interna.test")

  it("monta o endereço da API com a busca", () => {
    expect(apiTarget(apiUrl, "v1/pedidos", "?pagina=2")?.href).toBe(
      "http://api.interna.test/api/v1/pedidos?pagina=2"
    )
  })

  it("recusa caminho que sai de /api/", () => {
    expect(apiTarget(apiUrl, "../health/ready", "")).toBeUndefined()
    expect(apiTarget(apiUrl, "%2e%2e/health/ready", "")).toBeUndefined()
  })
})

describe("cabeçalhos repassados", () => {
  it("para a API: tira os cookies do navegador e põe o token da sessão", () => {
    const headers = forwardedRequestHeaders(
      new Headers({
        cookie: "devkit-produto-session=abc",
        authorization: "Bearer do-navegador",
        "x-tenant-id": "0192f0c4-0000-7000-8000-000000000001",
      }),
      "token-da-sessao"
    )

    expect(headers.get("cookie")).toBeNull()
    expect(headers.get("authorization")).toBe("Bearer token-da-sessao")
    expect(headers.get("x-tenant-id")).toBe(
      "0192f0c4-0000-7000-8000-000000000001"
    )
  })

  it("para a API: só o endereço de quem chamou passa a ser enviado", () => {
    const headers = forwardedRequestHeaders(
      new Headers({
        cookie: "devkit-produto-session=abc",
        host: "app.test",
        "accept-encoding": "gzip",
        forwarded: "for=9.9.9.9",
        "x-forwarded-for": "9.9.9.9",
        "x-forwarded-host": "falso.test",
        "x-forwarded-proto": "http",
        "x-real-ip": "8.8.8.8",
        "cf-connecting-ip": "8.8.4.4",
        "true-client-ip": "1.1.1.1",
      }),
      "token-da-sessao",
      "192.168.0.50"
    )

    expect(headers.get("x-forwarded-for")).toBe("192.168.0.50")
    expect(headers.get("cookie")).toBeNull()
    expect(headers.get("host")).toBeNull()
    expect(headers.get("accept-encoding")).toBeNull()
    expect(headers.get("forwarded")).toBeNull()
    expect(headers.get("x-forwarded-host")).toBeNull()
    expect(headers.get("x-forwarded-proto")).toBeNull()
    expect(headers.get("x-real-ip")).toBeNull()
    expect(headers.get("cf-connecting-ip")).toBeNull()
    expect(headers.get("true-client-ip")).toBeNull()
  })

  it("para a API: sem endereço, nenhum cabeçalho de encaminhamento sai", () => {
    const headers = forwardedRequestHeaders(
      new Headers({ "x-forwarded-for": "9.9.9.9" }),
      "token-da-sessao"
    )

    expect(headers.get("x-forwarded-for")).toBeNull()
  })

  it("para o navegador: não deixa a API gravar cookie nem a compressão já desfeita", () => {
    const headers = forwardedResponseHeaders(
      new Headers({
        "set-cookie": "api=1",
        "content-encoding": "gzip",
        "content-type": "application/json",
      })
    )

    expect(headers.get("set-cookie")).toBeNull()
    expect(headers.get("content-encoding")).toBeNull()
    expect(headers.get("content-type")).toBe("application/json")
  })
})

describe("loggableError", () => {
  it("grava só a mensagem de um erro comum", () => {
    expect(
      loggableError(new Error("connect ECONNREFUSED 127.0.0.1:4000"))
    ).toBe("connect ECONNREFUSED 127.0.0.1:4000")
  })

  it("não grava o conteúdo de algo lançado que não é um erro", () => {
    const tokens = { access_token: "eyJhbGciOiJSUzI1NiJ9.segredo" }

    expect(loggableError(tokens)).toBe("non-Error value thrown")
  })
})

describe("callerAddress", () => {
  const edgeProxy = "172.30.43.2"
  const address = (connectionIp: string | undefined, xForwardedFor?: string) =>
    callerAddress(
      new Headers(
        xForwardedFor === undefined ? {} : { "x-forwarded-for": xForwardedFor }
      ),
      connectionIp,
      edgeProxy
    )

  it("do proxy da borda, vale só o último item, o que ele gravou", () => {
    expect(address(edgeProxy, "9.9.9.9, 203.0.113.7")).toBe("203.0.113.7")
    expect(address(edgeProxy, " 2001:db8::7 ")).toBe("2001:db8::7")
  })

  it("do proxy da borda sem endereço válido no cabeçalho, fica o da conexão", () => {
    expect(address(edgeProxy)).toBe(edgeProxy)
    expect(address(edgeProxy, "")).toBe(edgeProxy)
    expect(address(edgeProxy, "203.0.113.7, falso")).toBe(edgeProxy)
    expect(address(edgeProxy, "203.0.113.7:51000")).toBe(edgeProxy)
  })

  it("reconhece o proxy escrito como IPv6 com IPv4 dentro", () => {
    expect(address(`::ffff:${edgeProxy}`, "203.0.113.7")).toBe("203.0.113.7")
    expect(address("::ffff:ac1e:2b02", "203.0.113.7")).toBe("203.0.113.7")
  })

  it("conexão IPv6 com zona não é o proxy e não derruba a chamada", () => {
    expect(address("fe80::1%eth0", "203.0.113.7")).toBe("fe80::1%eth0")
  })

  it("reconhece o proxy IPv6 escrito de outro jeito", () => {
    expect(
      callerAddress(
        new Headers({ "x-forwarded-for": "203.0.113.7" }),
        "fd00::2",
        "FD00:0:0::02"
      )
    ).toBe("203.0.113.7")
  })

  it("de outro endereço, ou sem proxy configurado, ignora o cabeçalho", () => {
    expect(address("198.51.100.20", "203.0.113.7")).toBe("198.51.100.20")
    expect(
      callerAddress(
        new Headers({ "x-forwarded-for": "203.0.113.7" }),
        edgeProxy,
        undefined
      )
    ).toBe(edgeProxy)
    expect(address(undefined, "203.0.113.7")).toBeUndefined()
  })
})

// A página da saída que falhou nunca é
// destino depois do login (RN-AUT-26).
it("a página Não foi possível sair não é destino depois do login", async () => {
  const { sanitizeReturnTo } = await import("../auth-utils.server")
  expect(sanitizeReturnTo("/saida")).toBe("/")
  expect(sanitizeReturnTo("/SAIDA?x=1")).toBe("/")
})
