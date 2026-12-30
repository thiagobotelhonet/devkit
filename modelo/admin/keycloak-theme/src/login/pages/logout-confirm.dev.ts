import type { DeepPartial } from "keycloakify/tools/DeepPartial"
import type { KcContext } from "../KcContext"

export const logoutConfirmScenarios = {
  padrao: {},
  "sem-saida": {
    logoutConfirm: { skipLink: true },
  },
  // Mensagem do Keycloak acima do conteúdo, que esta página mostra pelo layout.
  "com-mensagem": {
    message: {
      type: "warning",
      summary: "Confirme a saída para encerrar a sessão neste navegador.",
    },
  },
} satisfies Record<
  string,
  DeepPartial<Extract<KcContext, { pageId: "logout-confirm.ftl" }>>
>
