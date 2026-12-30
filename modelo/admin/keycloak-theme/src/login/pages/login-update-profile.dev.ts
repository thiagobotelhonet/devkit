import type { DeepPartial } from "keycloakify/tools/DeepPartial"
import type { KcContext } from "../KcContext"
import { fieldErrors } from "../login-dev-errors"

/**
 * A base da biblioteca traz os quatro atributos do perfil padrão (usuário,
 * e-mail, nome e sobrenome), todos obrigatórios e vazios. O cenário representa
 * a conta com o e-mail e sem o nome, com o sobrenome opcional.
 */
const accountWithoutName = {
  username: { value: "rita.souza@exemplo.com.br" },
  email: { value: "rita.souza@exemplo.com.br" },
  lastName: { required: false },
}

export const loginUpdateProfileScenarios = {
  /**
   * Como o Keycloak abre a página da conta sem nome: o nome vazio, já marcado
   * com "Preencha este campo.", e o sobrenome opcional, sem erro. A página só
   * mostra o erro depois que a pessoa sai do campo vazio.
   */
  padrao: {
    profile: { attributesByName: accountWithoutName },
    messagesPerField: fieldErrors({
      // biome-ignore lint/suspicious/noTemplateCurlyInString: this is the Keycloak message key marker, not an interpolation
      firstName: "${error-user-attribute-required}",
    }),
  },
  /**
   * Erro de preenchimento num campo já preenchido, depois do envio. O valor é a
   * chave de mensagem que o Keycloak manda, e é por ela que a página mostra o
   * texto em português declarado no `login.i18n.ts`.
   */
  "erro-de-validacao": {
    profile: {
      attributesByName: { ...accountWithoutName, firstName: { value: "R1ta" } },
    },
    messagesPerField: fieldErrors({
      // biome-ignore lint/suspicious/noTemplateCurlyInString: this is the Keycloak message key marker, not an interpolation
      firstName: "${shouldMatchPattern}",
    }),
  },
  "acao-do-app": {
    isAppInitiatedAction: true,
    profile: { attributesByName: accountWithoutName },
  },
  // O campo oculto que o realm manda de verdade é o do idioma da conta.
  "campo-oculto": {
    profile: {
      attributesByName: {
        ...accountWithoutName,
        locale: {
          name: "locale",
          // biome-ignore lint/suspicious/noTemplateCurlyInString: this is the Keycloak message key marker, not an interpolation
          displayName: "${locale}",
          required: false,
          readOnly: false,
          validators: {},
          annotations: { inputType: "hidden" },
          value: "pt-BR",
        },
      },
    },
  },
  // Atributo somente leitura aparece visível e desabilitado, nunca escondido.
  "atributo-somente-leitura": {
    profile: {
      attributesByName: {
        username: accountWithoutName.username,
        email: { value: "rita.souza@exemplo.com.br", readOnly: true },
      },
    },
  },
} satisfies Record<
  string,
  DeepPartial<Extract<KcContext, { pageId: "login-update-profile.ftl" }>>
>
