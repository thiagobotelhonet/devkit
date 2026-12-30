import type { DeepPartial } from "keycloakify/tools/DeepPartial"
import type { KcContext } from "../KcContext"
import { fieldErrors } from "../login-dev-errors"

/**
 * O Keycloak manda chaves de mensagem neste campo, e não nomes de produto. A
 * base da biblioteca traz os nomes prontos, o que esconderia a dependência das
 * chaves declaradas no `login.i18n.ts`.
 */
const supportedApplications = [
  "totpAppFreeOTPName",
  "totpAppGoogleName",
  "totpAppMicrosoftAuthenticatorName",
]

const existingCredential = [{ id: "id1", userLabel: "Celular do trabalho" }]

export const loginConfigTotpScenarios = {
  padrao: {
    totp: { supportedApplications },
  },
  "segredo-em-texto": {
    mode: "manual",
    totp: { supportedApplications },
  },
  "codigo-invalido": {
    totp: { supportedApplications },
    messagesPerField: fieldErrors({
      totp: "Código inválido. Use o próximo código que o aplicativo mostrar.",
    }),
  },
  "outro-dispositivo": {
    totp: { supportedApplications, otpCredentials: existingCredential },
  },
  "acao-do-app": {
    isAppInitiatedAction: true,
    totp: { supportedApplications },
  },
} satisfies Record<
  string,
  DeepPartial<Extract<KcContext, { pageId: "login-config-totp.ftl" }>>
>
