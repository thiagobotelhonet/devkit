import type { DeepPartial } from "keycloakify/tools/DeepPartial"
import type { KcContext } from "../KcContext"
import { fieldErrors } from "../login-dev-errors"

export const loginResetPasswordScenarios = {
  padrao: {},
  // O e-mail em branco que chegou ao Keycloak (RN-AUT-12). A página confere
  // antes do envio, então o caso só aparece sem o tema no navegador.
  erro: {
    messagesPerField: fieldErrors({ username: "Informe o e-mail." }),
  },
} satisfies Record<
  string,
  DeepPartial<Extract<KcContext, { pageId: "login-reset-password.ftl" }>>
>
