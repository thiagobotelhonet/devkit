import { createGetKcContextMock } from "keycloakify/login/KcContext"
import { kcEnvDefaults, themeNames } from "../kc.gen"
import type {
  KcContext,
  KcContextExtension,
  KcContextExtensionPerPage,
} from "./KcContext"
import { errorScenarios } from "./pages/error.dev"
import { infoScenarios } from "./pages/info.dev"
import { loginScenarios } from "./pages/login.dev"
import { loginConfigTotpScenarios } from "./pages/login-config-totp.dev"
import { loginOtpScenarios } from "./pages/login-otp.dev"
import { loginPageExpiredScenarios } from "./pages/login-page-expired.dev"
import { loginResetPasswordScenarios } from "./pages/login-reset-password.dev"
import { loginUpdatePasswordScenarios } from "./pages/login-update-password.dev"
import { loginUpdateProfileScenarios } from "./pages/login-update-profile.dev"
import { loginVerifyEmailScenarios } from "./pages/login-verify-email.dev"
import { logoutConfirmScenarios } from "./pages/logout-confirm.dev"
import { selectAuthenticatorScenarios } from "./pages/select-authenticator.dev"

const kcContextExtension: KcContextExtension = {
  themeName: themeNames[0],
  properties: {
    ...kcEnvDefaults,
    // Origem simulada: no Keycloak, é a do front, na porta do ambiente local.
    DEVKIT_PRODUTO_WEB_ORIGIN: "https://devkit-produto.example.test",
  },
}

const kcContextExtensionPerPage: KcContextExtensionPerPage = {}

/** O `kcContext` simulado do `dev:login` e dos testes, com o realm do Devkit Produto. */
export const { getKcContextMock } = createGetKcContextMock({
  kcContextExtension,
  kcContextExtensionPerPage,
  overrides: {
    locale: { currentLanguageTag: "pt-BR" },
    realm: { displayName: "Devkit Produto" },
  },
  overridesPerPage: {
    "login.ftl": {
      realm: { registrationAllowed: false, rememberMe: false },
    },
  },
})

function pick<T extends Record<string, unknown>>(
  scenarios: T,
  name: string | null
): T[keyof T] {
  return (scenarios[name ?? "padrao"] ?? scenarios.padrao) as T[keyof T]
}

type DevScreen = (scenario: string | null) => KcContext

/**
 * Uma entrada por valor de `?tela=`. Cada entrada fecha sobre o próprio
 * `pageId` e o próprio mapa de cenários, o que preserva o tipo exato por página
 * exigido pelo `overrides` do `getKcContextMock`.
 */
const devScreens: Record<string, DevScreen | undefined> = {
  codigo: (scenario) =>
    getKcContextMock({
      pageId: "login-otp.ftl",
      overrides: pick(loginOtpScenarios, scenario),
    }),
  "cadastro-do-codigo": (scenario) =>
    getKcContextMock({
      pageId: "login-config-totp.ftl",
      overrides: pick(loginConfigTotpScenarios, scenario),
    }),
  "esqueci-a-senha": (scenario) =>
    getKcContextMock({
      pageId: "login-reset-password.ftl",
      overrides: pick(loginResetPasswordScenarios, scenario),
    }),
  "nova-senha": (scenario) =>
    getKcContextMock({
      pageId: "login-update-password.ftl",
      overrides: pick(loginUpdatePasswordScenarios, scenario),
    }),
  informacao: (scenario) =>
    getKcContextMock({
      pageId: "info.ftl",
      overrides: pick(infoScenarios, scenario),
    }),
  erro: (scenario) =>
    getKcContextMock({
      pageId: "error.ftl",
      overrides: pick(errorScenarios, scenario),
    }),
  "pagina-expirada": (scenario) =>
    getKcContextMock({
      pageId: "login-page-expired.ftl",
      overrides: pick(loginPageExpiredScenarios, scenario),
    }),
  "verificar-e-mail": (scenario) =>
    getKcContextMock({
      pageId: "login-verify-email.ftl",
      overrides: pick(loginVerifyEmailScenarios, scenario),
    }),
  perfil: (scenario) =>
    getKcContextMock({
      pageId: "login-update-profile.ftl",
      overrides: pick(loginUpdateProfileScenarios, scenario),
    }),
  "confirmar-saida": (scenario) =>
    getKcContextMock({
      pageId: "logout-confirm.ftl",
      overrides: pick(logoutConfirmScenarios, scenario),
    }),
  "escolher-metodo": (scenario) =>
    getKcContextMock({
      pageId: "select-authenticator.ftl",
      overrides: pick(selectAuthenticatorScenarios, scenario),
    }),
}

export function getDevKcContext(search: URLSearchParams): KcContext {
  const scenario = search.get("situacao")
  const screen = devScreens[search.get("tela") ?? ""]

  if (screen !== undefined) {
    return screen(scenario)
  }

  return getKcContextMock({
    pageId: "login.ftl",
    overrides: pick(loginScenarios, scenario),
  })
}
