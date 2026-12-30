import { describe, expect, it } from "vitest"
import { checkLoginEmail, checkResetEmail } from "../email"

// Conferência do e-mail no navegador: na página de entrada, o formato da RN-AUT-05; no "Esqueceu a
// senha?", só o vazio (RN-AUT-12). Os dois tiram os espaços das pontas e mandam o e-mail sem eles.

describe("e-mail da página de entrada (RN-AUT-05, Esquema 'E-mail digitado')", () => {
  it.each([
    ["vazio", ""],
    ["só espaços", "   "],
    ["sem nada depois do @", "rita.souza@"],
    ["sem nada antes do @", "@exemplo.com.br"],
    ["com dois @", "rita.souza@@exemplo.com.br"],
    ["sem domínio", "rita.souza"],
  ])("%s: recusa com a mensagem do e-mail", (_, typed) => {
    expect(checkLoginEmail(typed)).toEqual({ ok: false })
  })

  it("espaços nas pontas: segue sem eles", () => {
    expect(checkLoginEmail(" rita.souza@exemplo.com.br ")).toEqual({
      ok: true,
      email: "rita.souza@exemplo.com.br",
    })
  })

  it("maiúsculas seguem como digitadas: o Keycloak não diferencia", () => {
    expect(checkLoginEmail("RITA.SOUZA@EXEMPLO.COM.BR")).toEqual({
      ok: true,
      email: "RITA.SOUZA@EXEMPLO.COM.BR",
    })
  })
})

describe("e-mail do 'Esqueceu a senha?' (RN-AUT-12)", () => {
  it.each([
    ["vazio", ""],
    ["só espaços", "   "],
  ])("%s: o pedido não sai", (_, typed) => {
    expect(checkResetEmail(typed)).toEqual({ ok: false })
  })

  it("espaços nas pontas: sai sem eles", () => {
    expect(checkResetEmail(" rita.souza@exemplo.com.br ")).toEqual({
      ok: true,
      email: "rita.souza@exemplo.com.br",
    })
  })

  it("sem @: sai do mesmo jeito, e a resposta é a confirmação de sempre (RN-AUT-13)", () => {
    expect(checkResetEmail("rita.souza")).toEqual({
      ok: true,
      email: "rita.souza",
    })
  })
})
