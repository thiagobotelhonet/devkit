import { describe, expect, it } from "vitest"
import {
  backToAppUrl,
  errorPageExits,
  firstFilledUrl,
  freshLoginUrl,
  loginErrorMessage,
  loginExitUrl,
  toPlainText,
} from "../login.utils"
import type { LoginErrorMessageKey } from "../login-error-messages"
import { translationsAsTheBuildReadsThem } from "./login.fixtures"

const ptBr = translationsAsTheBuildReadsThem()["pt-BR"] ?? {}
const msgStr = (key: LoginErrorMessageKey) => ptBr[key] ?? ""

const generic =
  "Não foi possível concluir o login. Volte ao login e tente de novo."

describe("toPlainText", () => {
  it("tira a marcação e resolve as entidades que o Keycloak manda", () => {
    expect(toPlainText("<span>E-mail ou senha inv&aacute;lidos.</span>")).toBe(
      "E-mail ou senha inválidos."
    )
  })
})

describe("firstFilledUrl", () => {
  it("pula o endereço vazio ou só com espaços", () => {
    expect(firstFilledUrl(undefined, " ", "https://devkit-produto.test")).toBe(
      "https://devkit-produto.test"
    )
  })

  it("sem nenhum endereço, não há saída", () => {
    expect(firstFilledUrl("", undefined)).toBeUndefined()
  })
})

describe("loginErrorMessage", () => {
  it("as traduções do tema chegam ao build", () => {
    expect(ptBr.loginErrorGeneric).toBe(generic)
  })

  it("reconhece o texto com espaços nas pontas", () => {
    expect(loginErrorMessage("  E-mail ou senha inválidos. ", msgStr)).toBe(
      "E-mail ou senha inválidos."
    )
  })

  it("com o {0} da política, aceita só o texto com o número no lugar", () => {
    expect(loginErrorMessage("Use pelo menos 12 caracteres.", msgStr)).toBe(
      "Use pelo menos 12 caracteres."
    )
    expect(loginErrorMessage("Use pelo menos caracteres.", msgStr)).toBe(
      generic
    )
  })

  it("um pedaço do texto conhecido não basta", () => {
    expect(loginErrorMessage("E-mail ou senha", msgStr)).toBe(generic)
  })
})

describe("backToAppUrl", () => {
  const kcContext = {
    url: { loginRestartFlowUrl: "https://identity.test/restart" },
    properties: { DEVKIT_PRODUTO_WEB_ORIGIN: "https://devkit-produto.test" },
  }

  it("com o aviso de muitas tentativas, leva ao início do Devkit Produto", () => {
    expect(
      backToAppUrl(
        " Muitas tentativas de entrar em pouco tempo. Aguarde alguns minutos e tente de novo. ",
        msgStr,
        kcContext
      )
    ).toBe("https://devkit-produto.test")
  })

  it("sem a DEVKIT_PRODUTO_WEB_ORIGIN nem o reinício do login, não há saída", () => {
    expect(
      backToAppUrl(msgStr("loginTimeout"), msgStr, {
        url: { loginRestartFlowUrl: "" },
        properties: { DEVKIT_PRODUTO_WEB_ORIGIN: "" },
      })
    ).toBeUndefined()
  })
})

const appOrigin = "https://devkit-produto.test"
const staleLogin =
  "https://identity.test/realms/devkit-produto/login-actions/authenticate?tab_id=x"

// Depois da senha nova salva, a sessão de login do Keycloak já acabou, e o
// `loginUrl` dela cai em "ative os cookies": a volta é o início do Devkit Produto.
describe("freshLoginUrl", () => {
  it("prefere o início do Devkit Produto ao loginUrl da sessão", () => {
    expect(
      freshLoginUrl({
        url: { loginUrl: staleLogin },
        properties: { DEVKIT_PRODUTO_WEB_ORIGIN: appOrigin },
      })
    ).toBe(appOrigin)
  })

  it("sem a DEVKIT_PRODUTO_WEB_ORIGIN, usa o loginUrl", () => {
    expect(
      freshLoginUrl({
        url: { loginUrl: staleLogin },
        properties: { DEVKIT_PRODUTO_WEB_ORIGIN: "" },
      })
    ).toBe(staleLogin)
  })
})

describe("loginExitUrl", () => {
  it("prefere o endereço que o Keycloak manda na página", () => {
    expect(
      loginExitUrl({
        url: { loginUrl: staleLogin },
        properties: { DEVKIT_PRODUTO_WEB_ORIGIN: appOrigin },
      })
    ).toBe(staleLogin)
  })

  it("sem ele, usa o início do Devkit Produto", () => {
    expect(
      loginExitUrl({
        url: { loginUrl: "" },
        properties: { DEVKIT_PRODUTO_WEB_ORIGIN: appOrigin },
      })
    ).toBe(appOrigin)
  })
})

describe("errorPageExits", () => {
  const restart = "https://identity.test/restart"
  const kcContext = {
    url: { loginUrl: staleLogin, loginRestartFlowUrl: restart },
    properties: { DEVKIT_PRODUTO_WEB_ORIGIN: appOrigin },
  }

  it.each([
    "cookieNotFoundMessage",
    "expiredActionMessage",
    "loginErrorGeneric",
  ] as const)(
    "com %s, a volta abre um login novo pelo Devkit Produto",
    (key) => {
      expect(errorPageExits(msgStr(key), msgStr, kcContext)).toEqual({
        appHref: undefined,
        loginHref: appOrigin,
      })
    }
  )

  it.each([
    "loginTimeout",
    "expiredCodeMessage",
    "accountTemporarilyDisabledMessage",
  ] as const)("com %s, fica só 'Voltar para o Devkit Produto'", (key) => {
    expect(errorPageExits(msgStr(key), msgStr, kcContext)).toEqual({
      appHref: appOrigin,
      loginHref: undefined,
    })
  })

  it("sem a DEVKIT_PRODUTO_WEB_ORIGIN, 'Voltar para o Devkit Produto' leva ao reinício do login", () => {
    expect(
      errorPageExits(msgStr("loginTimeout"), msgStr, {
        ...kcContext,
        properties: { DEVKIT_PRODUTO_WEB_ORIGIN: "" },
      })
    ).toEqual({ appHref: restart, loginHref: undefined })
  })
})
