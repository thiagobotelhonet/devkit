import type { DeepPartial } from "keycloakify/tools/DeepPartial"
import type { KcContext } from "../KcContext"

export const loginPageExpiredScenarios = {
  padrao: {},
  /**
   * Sem o endereço de reinício nem o `loginUrl`, o reiniciar usa o início do
   * Devkit Produto (DEVKIT_PRODUTO_WEB_ORIGIN).
   */
  "sem-endereco": {
    url: { loginRestartFlowUrl: "", loginUrl: "" },
  },
  // Tempo esgotado, com "Voltar para o Devkit Produto" pelo layout (RN-AUT-31).
  "tempo-esgotado": {
    message: {
      type: "error",
      summary: "O tempo para entrar acabou. Volte ao login e tente de novo.",
    },
  },
} satisfies Record<
  string,
  DeepPartial<Extract<KcContext, { pageId: "login-page-expired.ftl" }>>
>
