import { describe, expect, it } from "vitest"
import {
  contentSecurityPolicy,
  createNonce,
  withSecurityHeaders,
} from "../security-headers.server"

const issuer = "https://entrar.loja.test/realms/loja"
const context = {
  nonce: "visita-1",
  appOrigin: "https://painel.loja.test",
  issuer,
}

const page = (headers?: HeadersInit) =>
  new Response("<p>oi</p>", {
    headers: { "content-type": "text/html; charset=utf-8", ...headers },
  })

describe("withSecurityHeaders", () => {
  it("na página, só o script com o código da visita roda, e ninguém a põe dentro de outra", () => {
    const { headers } = withSecurityHeaders(page(), context)
    const policy = headers.get("content-security-policy")

    expect(policy).toContain("script-src 'self' 'nonce-visita-1'")
    expect(policy).not.toMatch(/script-src[^;]*unsafe/)
    expect(policy).toContain("frame-ancestors 'none'")
    expect(headers.get("x-frame-options")).toBe("DENY")
    expect(headers.get("x-content-type-options")).toBe("nosniff")
    expect(headers.get("referrer-policy")).toBe("same-origin")
  })

  it("a saída pode terminar no Keycloak, e em mais nenhum outro endereço", () => {
    expect(contentSecurityPolicy("n", issuer)).toContain(
      "form-action 'self' https://entrar.loja.test;"
    )
    expect(contentSecurityPolicy("n")).toContain("form-action 'self';")
    expect(contentSecurityPolicy("n", "endereço errado")).toContain(
      "form-action 'self';"
    )
  })

  it("no que não é página, nada carrega", () => {
    const { headers } = withSecurityHeaders(Response.json({}), context)
    expect(headers.get("content-security-policy")).toBe(
      "default-src 'none'; frame-ancestors 'none'"
    )
  })

  it("mantém o que a API já mandou", () => {
    const { headers } = withSecurityHeaders(
      page({
        "referrer-policy": "no-referrer",
        "content-security-policy": "x",
      }),
      context
    )
    expect(headers.get("referrer-policy")).toBe("no-referrer")
    expect(headers.get("content-security-policy")).toBe("x")
  })

  it("só pede HTTPS sempre quando o painel já está em HTTPS", () => {
    const hsts = (appOrigin?: string) =>
      withSecurityHeaders(page(), { ...context, appOrigin }).headers.get(
        "strict-transport-security"
      )
    expect(hsts("https://painel.loja.test")).toBe("max-age=31536000")
    expect(hsts("http://localhost:3000")).toBeNull()
    expect(hsts(undefined)).toBeNull()
  })

  it("alcança também o redirecionamento, que não deixa mexer nos cabeçalhos", () => {
    const answer = withSecurityHeaders(
      Response.redirect("https://painel.loja.test/", 302),
      context
    )
    expect(answer.status).toBe(302)
    expect(answer.headers.get("location")).toBe("https://painel.loja.test/")
    expect(answer.headers.get("x-content-type-options")).toBe("nosniff")
  })
})

it("cada visita tem um código diferente", () => {
  const codes = new Set(Array.from({ length: 50 }, createNonce))
  expect(codes.size).toBe(50)
  for (const code of codes) expect(code).toMatch(/^[A-Za-z0-9+/]{22}==$/)
})
