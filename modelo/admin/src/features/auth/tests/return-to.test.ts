import { describe, expect, it } from "vitest"
import { sanitizeReturnTo } from "../api/auth.services"

describe("sanitizeReturnTo", () => {
  it("mantém um caminho do próprio app, com busca e âncora", () => {
    expect(sanitizeReturnTo("/clientes?pagina=2#topo")).toBe(
      "/clientes?pagina=2#topo"
    )
  })

  it.each([
    ["vazio", ""],
    ["ausente", undefined],
    ["nulo", null],
    ["endereço absoluto", "https://evil.example/roubo"],
    ["endereço sem esquema", "//evil.example/roubo"],
    ["barra invertida", "/\\evil.example"],
    ["barra invertida no meio", "/a\\b"],
    ["caminho relativo", "clientes"],
    ["javascript", "javascript:alert(1)"],
    ["tabulação que vira //", "/\t/evil.example"],
    ["ponto que vira //", "/.//evil.example"],
  ])("troca %s pelo início", (_, value) => {
    expect(sanitizeReturnTo(value)).toBe("/")
  })

  it.each([
    "/login",
    "/login?voltarPara=%2F",
    "/auth/callback?code=abc&state=xyz",
    "/auth/login",
    "/LOGIN",
    "/Auth/Callback?code=x&state=y",
  ])("não volta para a própria entrada (%s)", (value) => {
    expect(sanitizeReturnTo(value)).toBe("/")
  })

  it("a página Não foi possível sair não é destino (RN-AUT-26)", () => {
    expect(sanitizeReturnTo("/saida")).toBe("/")
    expect(sanitizeReturnTo("/Saida?x=1")).toBe("/")
  })

  it("aceita rota que só começa com o mesmo nome", () => {
    expect(sanitizeReturnTo("/login-historico")).toBe("/login-historico")
  })
})
