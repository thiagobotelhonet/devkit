import { afterEach, describe, expect, it, vi } from "vitest"
import {
  bffAuthClient,
  SignOutConnectionError,
  SignOutFailedError,
  SignOutRefusedError,
  signInUrl,
} from "../api/auth.navigation"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("signInUrl", () => {
  it("leva o destino ao login do BFF", () => {
    expect(signInUrl({ returnTo: "/usuarios?pagina=2" })).toBe(
      "/auth/login?returnTo=%2Fusuarios%3Fpagina%3D2"
    )
  })

  // RN-AUT-22 e RN-AUT-26: a sessão terminada e as outras abas pedem a senha de novo.
  it("com prompt=login, pede a senha mesmo com a sessão do Keycloak viva", () => {
    expect(signInUrl({ returnTo: "/usuarios", prompt: "login" })).toBe(
      "/auth/login?returnTo=%2Fusuarios&prompt=login"
    )
  })
})

describe("a volta pelo botão do navegador", () => {
  // RN-AUT-02, borda da RN-AUT-31: a página que volta do cache estava parada na
  // guarda, a caminho do login; recarregar roda a guarda de novo.
  it("recarrega a página que volta do cache de voltar e avançar", async () => {
    const reload = vi.fn()
    const replace = vi.fn()
    vi.stubGlobal("location", { ...window.location, reload, replace })

    /* Troca a entrada do histórico: o voltar do Keycloak vai à página de antes do Devkit Produto, sem prender no login. */
    const leaving = bffAuthClient.signIn({ returnTo: "/usuarios" })
    expect(replace).toHaveBeenCalledWith("/auth/login?returnTo=%2Fusuarios")
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true })
    )
    await leaving

    expect(reload).toHaveBeenCalledTimes(1)
  })
})

describe("a saída pelo BFF", () => {
  function answer(response: Response | Error | DOMException) {
    const fetchMock = vi.fn(async () => {
      if (!(response instanceof Response)) throw response
      return response
    })
    vi.stubGlobal("fetch", fetchMock)
    return fetchMock
  }

  it("chama o POST /auth/logout com JSON e limite de 5 segundos", async () => {
    const fetchMock = answer(new Response(null, { status: 204 }))

    await bffAuthClient.signOut()

    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ]
    expect(url).toBe("/auth/logout")
    expect(init.method).toBe("POST")
    expect(new Headers(init.headers).get("accept")).toBe("application/json")
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })

  // RN-AUT-28: sem resposta do servidor do Devkit Produto, a saída não acontece.
  it.each([
    ["sem rede", new TypeError("Failed to fetch")],
    [
      "passados os 5 segundos",
      new DOMException("The operation timed out", "TimeoutError"),
    ],
    [
      "com o proxy na frente do servidor respondendo 502",
      new Response("Bad Gateway", { status: 502 }),
    ],
  ])("%s, lança SignOutConnectionError", async (_, response) => {
    answer(response)

    await expect(bffAuthClient.signOut()).rejects.toBeInstanceOf(
      SignOutConnectionError
    )
  })

  // RN-AUT-29: o servidor respondeu, mas o Keycloak não; o app mostra a página
  // dele, sem tentar de novo sozinho.
  it("com Auth.SignOutFailed, lança SignOutFailedError, sem enviar formulário", async () => {
    answer(
      new Response(
        JSON.stringify({
          status: 502,
          title: "Não foi possível sair",
          code: "Auth.SignOutFailed",
        }),
        { status: 502, headers: { "content-type": "application/problem+json" } }
      )
    )
    const submit = vi.spyOn(HTMLFormElement.prototype, "submit")

    await expect(bffAuthClient.signOut()).rejects.toBeInstanceOf(
      SignOutFailedError
    )
    expect(submit).not.toHaveBeenCalled()
  })

  it("a recusa do próprio servidor não é tratada como falta de conexão", async () => {
    answer(
      new Response(JSON.stringify({ status: 403, title: "Acesso negado" }), {
        status: 403,
        headers: { "content-type": "application/problem+json" },
      })
    )

    await expect(bffAuthClient.signOut()).rejects.toBeInstanceOf(
      SignOutRefusedError
    )
  })
})
