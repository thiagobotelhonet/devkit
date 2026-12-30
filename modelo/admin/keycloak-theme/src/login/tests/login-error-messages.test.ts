import { describe, expect, it } from "vitest"
import { backToAppUrl, loginErrorMessage } from "../login.utils"
import type { LoginErrorMessageKey } from "../login-error-messages"
import { translationsAsTheBuildReadsThem } from "./login.fixtures"

const ptBr = translationsAsTheBuildReadsThem()["pt-BR"] ?? {}
const msgStr = (key: LoginErrorMessageKey) => ptBr[key] ?? ""

const generic =
  "Não foi possível concluir o login. Volte ao login e tente de novo."
const appOrigin = "https://devkit-produto.test"
const restart =
  "https://identity.test/realms/devkit-produto/login-actions/restart"
const kcContext = {
  url: { loginRestartFlowUrl: restart },
  properties: { DEVKIT_PRODUTO_WEB_ORIGIN: appOrigin },
}

// Mensagens das regras (RN-AUT-05 a RN-AUT-14 e RN-AUT-31): o Keycloak
// manda o texto já resolvido, e o tema o reconhece pelas traduções que ele
// mesmo reescreve. Cada linha: chave, texto que o Keycloak manda com o tema,
// texto que a página mostra e se a página oferece "Voltar para o Devkit Produto".
const rows = [
  ["invalidUserMessage", "E-mail ou senha inválidos.", false],
  ["invalidPasswordMessage", "E-mail ou senha inválidos.", false],
  [
    "accountTemporarilyDisabledMessage",
    "Muitas tentativas de entrar em pouco tempo. Aguarde alguns minutos e tente de novo.",
    true,
  ],
  [
    "accountTemporarilyDisabledMessageTotp",
    "Muitas tentativas de entrar em pouco tempo. Aguarde alguns minutos e tente de novo.",
    true,
  ],
  [
    "invalidTotpMessage",
    "Código inválido. Use o próximo código que o aplicativo mostrar.",
    false,
  ],
  ["missingUsernameMessage", "Informe o e-mail.", false],
  [
    "emailSentMessage",
    "Se houver uma conta com este e-mail, enviamos um link para criar uma senha nova. Ele vale por 30 minutos.",
    false,
  ],
  ["accountUpdatedMessage", "Sua conta foi atualizada.", false],
  [
    "expiredActionMessage",
    "Este link expirou. Peça um novo na tela de login.",
    false,
  ],
  [
    "expiredActionTokenNoSessionMessage",
    "Este link expirou. Peça um novo na tela de login.",
    false,
  ],
  [
    "expiredActionTokenSessionExistsMessage",
    "Este link expirou. Peça um novo na tela de login.",
    false,
  ],
  [
    "cookieNotFoundMessage",
    "Para entrar no Devkit Produto, ative os cookies do navegador e tente de novo.",
    false,
  ],
  [
    "loginTimeout",
    "O tempo para entrar acabou. Volte ao login e tente de novo.",
    true,
  ],
  [
    "expiredCodeMessage",
    "O tempo para entrar acabou. Volte ao login e tente de novo.",
    true,
  ],
  ["accountDisabledMessage", generic, false],
  ["registrationNotAllowedMessage", generic, false],
  ["clientDisabledMessage", generic, false],
] as const

describe("mensagens das regras de autenticação (RN-AUT)", () => {
  it.each(rows)("%s: o tema traduz para o texto da regra", (key, text) => {
    expect(ptBr[key]).toBe(text)
  })

  it.each(rows)("%s: a página mostra o texto como veio", (_, text) => {
    expect(loginErrorMessage(text, msgStr)).toBe(text)
  })

  it.each(rows)(
    "%s: 'Voltar para o Devkit Produto' aparece só com tempo esgotado e muitas tentativas",
    (_, text, offersBack) => {
      expect(backToAppUrl(text, msgStr, kcContext)).toBe(
        offersBack ? appOrigin : undefined
      )
    }
  )

  // A política de senha manda o número da regra no lugar do {0}.
  it.each([
    ["invalidPasswordMinLengthMessage", "Use pelo menos 12 caracteres."],
    ["invalidPasswordMaxLengthMessage", "Use no máximo 64 caracteres."],
    ["invalidPasswordNotEmailMessage", "A senha não pode ser o seu e-mail."],
    ["invalidPasswordHistoryMessage", "Use uma senha diferente das 3 últimas."],
  ] as const)("%s: a página mostra %s", (key, text) => {
    expect(loginErrorMessage(text, msgStr)).toBe(text)
    expect(backToAppUrl(text, msgStr, kcContext)).toBeUndefined()
    expect(ptBr[key]).toBeTruthy()
  })
})

describe("qualquer outra mensagem (RN-AUT-31)", () => {
  it.each([
    ["texto padrão do Keycloak em inglês", "Invalid username or password."],
    [
      "texto padrão do Keycloak em português",
      "Nome de usuário ou senha inválida.",
    ],
    [
      "política de senha que o realm não usa",
      "Senha inválida: deve conter pelo menos 1 dígito(s).",
    ],
    ["mensagem vazia", ""],
  ])(
    "%s: vira o texto genérico, sem 'Voltar para o Devkit Produto'",
    (_, text) => {
      expect(loginErrorMessage(text, msgStr)).toBe(generic)
      expect(backToAppUrl(text, msgStr, kcContext)).toBeUndefined()
    }
  )
})

// Sem a DEVKIT_PRODUTO_WEB_ORIGIN no Keycloak, o botão leva ao reinício do
// login, que é falha de configuração.
describe("endereço de 'Voltar para o Devkit Produto'", () => {
  it("sem a DEVKIT_PRODUTO_WEB_ORIGIN, usa o reinício do login", () => {
    expect(
      backToAppUrl(msgStr("loginTimeout"), msgStr, {
        ...kcContext,
        properties: { DEVKIT_PRODUTO_WEB_ORIGIN: " " },
      })
    ).toBe(restart)
  })
})
