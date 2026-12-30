import englishMessages from "keycloakify/login/i18n/messages_defaultSet/en"
import { describe, expect, it } from "vitest"
import { knownLoginErrorKeys } from "../login-error-messages"
import { translationsAsTheBuildReadsThem } from "./login.fixtures"

const translations = translationsAsTheBuildReadsThem()
const ptBr = translations["pt-BR"] ?? {}
const english: Record<string, string> = englishMessages

// RN-AUT-03: o realm só tem pt-BR, e o tema não traz outro idioma.
it("o tema traduz só para pt-BR", () => {
  expect(Object.keys(translations)).toEqual(["pt-BR"])
})

// Textos fixos das páginas, das regras de autenticação (docs/regras/autenticacao.md).
describe("textos fixos das páginas", () => {
  it.each([
    ["loginHeading", "Entrar no Devkit Produto"],
    ["loginEmail", "E-mail"],
    ["loginContinue", "Continuar"],
    ["loginEmailPlaceholder", "nome@empresa.com.br"],
    ["loginEmailInvalid", "Informe o seu e-mail, como nome@empresa.com.br."],
    [
      "loginNoAccess",
      "Já usa o Devkit Produto e está sem acesso? Fale com quem administra o sistema.",
    ],
    ["loginRestart", "Trocar de usuário"],
    ["loginForgotPassword", "Esqueceu sua senha?"],
    ["passwordShow", "Mostrar senha"],
    ["capsLockOn", "A tecla de maiúsculas está ativada."],
    ["loginSubmit", "Entrar"],
    ["backToApplication", "Voltar para o Devkit Produto"],
    [
      "loginErrorGeneric",
      "Não foi possível concluir o login. Volte ao login e tente de novo.",
    ],
    ["showcaseEyebrow", "Acesso seguro"],
    ["showcaseHeadline", "Tudo o que a sua equipe precisa, num só lugar."],
    [
      "showcaseSignIn",
      "Entre com e-mail e senha e, quando pedido, um código de verificação.",
    ],
    [
      "showcaseAccess",
      "Quem administra decide quem entra e quando o acesso acaba.",
    ],
    ["showcaseDevices", "Funciona no navegador do computador e do celular."],
    ["showcaseFooter", "© Devkit Produto"],
    ["resetPasswordHeading", "Esqueceu a senha?"],
    [
      "resetPasswordDescription",
      "Enviaremos para o seu e-mail um link para criar uma senha nova.",
    ],
    ["resetPasswordSubmit", "Enviar link"],
    ["updatePasswordLogoutOthers", "Sair dos outros dispositivos"],
  ])("%s: %s", (key, text) => {
    expect(ptBr[key]).toBe(text)
  })
})

// A política de senha do realm, com o número da regra no lugar do {0}
// (RN-AUT-11).
describe("recusa da senha nova", () => {
  it.each([
    ["invalidPasswordMinLengthMessage", "Use pelo menos {0} caracteres."],
    ["invalidPasswordMaxLengthMessage", "Use no máximo {0} caracteres."],
    ["invalidPasswordNotEmailMessage", "A senha não pode ser o seu e-mail."],
    [
      "invalidPasswordHistoryMessage",
      "Use uma senha diferente das {0} últimas.",
    ],
  ])("%s: %s", (key, text) => {
    expect(ptBr[key]).toBe(text)
  })
})

describe("chaves do Keycloak reescritas", () => {
  it.each(knownLoginErrorKeys)(
    "%s não fica com o texto em inglês do Keycloak",
    (key) => {
      expect(ptBr[key]).toBeTruthy()
      expect(ptBr[key]).not.toBe(english[key])
    }
  )
})
