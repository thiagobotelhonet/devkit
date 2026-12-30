import type { DeepPartial } from "keycloakify/tools/DeepPartial"
import type { KcContext } from "../KcContext"

/**
 * O Keycloak manda chaves de mensagem em `displayName` e `helpText`, e a base da
 * biblioteca manda texto solto: sem as chaves reais, o `advancedMsg` da página
 * devolveria o próprio texto e esconderia esse caminho.
 */
const authenticationSelections = [
  {
    authExecId: "f607f83c-537e-42b7-99d7-c52d459afe84",
    // biome-ignore lint/suspicious/noTemplateCurlyInString: this is the Keycloak message key marker, not an interpolation
    displayName: "${otp-display-name}",
    // biome-ignore lint/suspicious/noTemplateCurlyInString: this is the Keycloak message key marker, not an interpolation
    helpText: "${otp-help-text}",
  },
  {
    authExecId: "5ed881b1-84cd-4e9b-b4d9-f329ea61a58c",
    // biome-ignore lint/suspicious/noTemplateCurlyInString: this is the Keycloak message key marker, not an interpolation
    displayName: "${password-display-name}",
    // biome-ignore lint/suspicious/noTemplateCurlyInString: this is the Keycloak message key marker, not an interpolation
    helpText: "${password-help-text}",
  },
]

export const selectAuthenticatorScenarios = {
  padrao: {
    auth: { authenticationSelections },
  },
  // Mensagem do Keycloak acima do conteúdo, que esta página mostra pelo layout.
  "com-mensagem": {
    auth: { authenticationSelections },
    message: {
      type: "info",
      summary: "Escolha como quer comprovar a sua identidade.",
    },
  },
} satisfies Record<
  string,
  DeepPartial<Extract<KcContext, { pageId: "select-authenticator.ftl" }>>
>
