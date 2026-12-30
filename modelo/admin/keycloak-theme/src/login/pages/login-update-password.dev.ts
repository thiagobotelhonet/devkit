import type { DeepPartial } from "keycloakify/tools/DeepPartial"
import type { KcContext } from "../KcContext"
import { fieldErrors } from "../login-dev-errors"

export const loginUpdatePasswordScenarios = {
  padrao: {},
  // Como o Keycloak abre a página pelo link de senha nova: o aviso de troca de
  // senha vem junto, e a página não o mostra, porque o título já diz o que
  // fazer.
  "link-de-senha-nova": {
    message: { type: "warning", summary: "Você precisa mudar sua senha." },
  },
  // Recusa da política do realm (RN-AUT-11), com o número no lugar do {0}.
  "senha-curta": {
    messagesPerField: fieldErrors({
      password: "Use pelo menos 12 caracteres.",
    }),
  },
  "senha-repetida": {
    messagesPerField: fieldErrors({
      password: "Use uma senha diferente das 3 últimas.",
    }),
  },
  "confirmacao-diferente": {
    messagesPerField: fieldErrors({
      "password-confirm": "As senhas não coincidem.",
    }),
  },
} satisfies Record<
  string,
  DeepPartial<Extract<KcContext, { pageId: "login-update-password.ftl" }>>
>
