import type { DeepPartial } from "keycloakify/tools/DeepPartial"
import type { KcContext } from "../KcContext"

export const loginVerifyEmailScenarios = {
  padrao: {
    user: { email: "rita.souza@exemplo.com.br" },
  },
  // `user` é opcional no tipo: é o caso da redação sem endereço.
  "sem-email": {
    user: undefined,
  },
  // Sem o `loginUrl`, a volta ao login usa a DEVKIT_PRODUTO_WEB_ORIGIN.
  "sem-endereco": {
    user: { email: "rita.souza@exemplo.com.br" },
    url: { loginUrl: "" },
  },
  /**
   * Com mensagem do Keycloak. Esta página passa `showMessage={false}`, porque já
   * mostra a instrução no aviso do corpo: o cenário serve para conferir que sai
   * um aviso só, e não dois empilhados.
   */
  "com-mensagem": {
    user: { email: "rita.souza@exemplo.com.br" },
    message: {
      type: "warning",
      summary: "Confirme o seu endereço de e-mail para ativar a conta.",
    },
  },
} satisfies Record<
  string,
  DeepPartial<Extract<KcContext, { pageId: "login-verify-email.ftl" }>>
>
