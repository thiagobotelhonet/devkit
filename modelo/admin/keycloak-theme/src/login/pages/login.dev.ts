import type { DeepPartial } from "keycloakify/tools/DeepPartial"
import type { KcContext } from "../KcContext"
import { fieldErrors } from "../login-dev-errors"

const email = "rita.souza@exemplo.com.br"
const tooManyAttempts =
  "Muitas tentativas de entrar em pouco tempo. Aguarde alguns minutos e tente de novo."

/**
 * Os cenários com `login.username` reproduzem a página que o Keycloak devolve
 * com o e-mail digitado: ela abre direto na etapa da senha.
 */
export const loginScenarios = {
  padrao: {},
  "senha-errada": {
    login: { username: email },
    messagesPerField: fieldErrors({ username: "E-mail ou senha inválidos." }),
  },
  bloqueio: {
    login: { username: email },
    messagesPerField: fieldErrors({ username: tooManyAttempts }),
  },
  "bloqueio-sem-endereco": {
    login: { username: email },
    messagesPerField: fieldErrors({ username: tooManyAttempts }),
    properties: { DEVKIT_PRODUTO_WEB_ORIGIN: "" },
  },
  "link-enviado": {
    login: { username: email },
    message: {
      type: "success",
      summary:
        "Se houver uma conta com este e-mail, enviamos um link para criar uma senha nova. Ele vale por 30 minutos.",
    },
  },
  "tempo-esgotado": {
    message: {
      type: "error",
      summary: "O tempo para entrar acabou. Volte ao login e tente de novo.",
    },
  },
  "mensagem-desconhecida": {
    message: { type: "error", summary: "Unexpected error when handling." },
  },
  "usuario-identificado": {
    usernameHidden: true,
    auth: { showUsername: true, attemptedUsername: email },
  },
} satisfies Record<
  string,
  DeepPartial<Extract<KcContext, { pageId: "login.ftl" }>>
>
