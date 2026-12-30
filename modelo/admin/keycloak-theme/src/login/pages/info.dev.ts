import type { DeepPartial } from "keycloakify/tools/DeepPartial"
import type { KcContext } from "../KcContext"

const accountUpdated = {
  type: "info",
  summary: "Sua conta foi atualizada.",
} as const

const pendingActionsDetail = {
  type: "info",
  summary: "Conclua as ações pendentes para terminar o primeiro acesso.",
} as const

/**
 * O mock da biblioteca manda `messageHeader` e `actionUri`; os cenários que
 * representam a página sem eles os zeram.
 */
const withoutHeaderNorAction = {
  messageHeader: undefined,
  requiredActions: undefined,
  actionUri: undefined,
  pageRedirectUri: undefined,
}

export const infoScenarios = {
  // Senha nova salva (RN-AUT-16): a mensagem é o título, e a volta abre um
  // login novo pelo início do Devkit Produto.
  padrao: {
    ...withoutHeaderNorAction,
    message: accountUpdated,
  },
  /**
   * Cabeçalho diferente da mensagem, o caso em que a página mostra os dois: o
   * cabeçalho no título e a mensagem no corpo. O `actionUri` do mock exercita a
   * saída de prosseguir com a ação.
   */
  "acoes-pendentes": {
    messageHeader: "accountUpdatedMessage",
    message: pendingActionsDetail,
    requiredActions: ["UPDATE_PASSWORD", "CONFIGURE_TOTP"],
  },
  // O cabeçalho accountUpdatedTitle resolve para a mesma frase da mensagem,
  // que sai só no título.
  "conta-atualizada": {
    ...withoutHeaderNorAction,
    messageHeader: "accountUpdatedTitle",
    message: accountUpdated,
  },
  // Link de senha nova já usado (RN-AUT-14).
  "link-expirado": {
    ...withoutHeaderNorAction,
    message: {
      type: "error",
      summary: "Este link expirou. Peça um novo na tela de login.",
    },
  },
  "sem-saida": {
    ...withoutHeaderNorAction,
    message: accountUpdated,
    skipLink: true,
  },
  // Sem a DEVKIT_PRODUTO_WEB_ORIGIN, a volta usa o url.loginUrl.
  "sem-endereco": {
    ...withoutHeaderNorAction,
    message: accountUpdated,
    properties: { DEVKIT_PRODUTO_WEB_ORIGIN: "" },
  },
} satisfies Record<
  string,
  DeepPartial<Extract<KcContext, { pageId: "info.ftl" }>>
>
