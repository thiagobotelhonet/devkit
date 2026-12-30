import type { DeepPartial } from "keycloakify/tools/DeepPartial"
import type { KcContext } from "../KcContext"

const expiredLink = {
  type: "error",
  summary: "Este link expirou. Peça um novo na tela de login.",
} as const

const timeout = {
  type: "error",
  summary: "O tempo para entrar acabou. Volte ao login e tente de novo.",
} as const

/**
 * Os cenários zeram `url.loginAction`: o mock comum o preenche, mas o Keycloak
 * não o manda nesta página. As mensagens vêm como o Keycloak as manda, já
 * resolvidas pelo tema.
 */
export const errorScenarios = {
  // Link de senha nova vencido ou já usado (RN-AUT-14).
  padrao: {
    message: expiredLink,
    url: { loginAction: "" },
  },
  // Sem a DEVKIT_PRODUTO_WEB_ORIGIN, a volta usa o url.loginUrl.
  "sem-endereco": {
    message: expiredLink,
    url: { loginAction: "" },
    properties: { DEVKIT_PRODUTO_WEB_ORIGIN: "" },
  },
  "cookies-desativados": {
    message: {
      type: "error",
      summary:
        "Para entrar no Devkit Produto, ative os cookies do navegador e tente de novo.",
    },
    url: { loginAction: "" },
  },
  "tempo-esgotado": {
    message: timeout,
    url: { loginAction: "" },
  },
  // Sem a DEVKIT_PRODUTO_WEB_ORIGIN, "Voltar para o Devkit Produto" leva ao reinício do login.
  "tempo-esgotado-sem-endereco": {
    message: timeout,
    url: { loginAction: "" },
    properties: { DEVKIT_PRODUTO_WEB_ORIGIN: "" },
  },
  // Mensagem sem tradução no tema, como a do console de conta fechado
  // (RN-AUT-38): a página mostra o texto genérico.
  "mensagem-do-keycloak": {
    message: { type: "error", summary: "Client disabled." },
    url: { loginAction: "" },
  },
  "sem-saida": {
    message: expiredLink,
    skipLink: true,
    url: { loginAction: "" },
  },
} satisfies Record<
  string,
  DeepPartial<Extract<KcContext, { pageId: "error.ftl" }>>
>
