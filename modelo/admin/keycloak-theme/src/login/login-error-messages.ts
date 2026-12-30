/**
 * As mensagens do Keycloak que as páginas mostram como vieram; qualquer outra
 * vira `loginErrorGeneric` (RN-AUT-31). A lista sai das mensagens das
 * RN-AUT-05 a RN-AUT-14 e RN-AUT-31. Os textos ficam em `login.i18n.ts`;
 * aqui só as chaves, num arquivo sem o Keycloakify, para o teste e as páginas
 * usarem a mesma lista.
 */
export const knownLoginErrorKeys = [
  "invalidUserMessage",
  "invalidPasswordMessage",
  "accountTemporarilyDisabledMessage",
  "accountTemporarilyDisabledMessageTotp",
  "invalidTotpMessage",
  "missingUsernameMessage",
  "emailSentMessage",
  "accountUpdatedMessage",
  "expiredActionMessage",
  "expiredActionTokenNoSessionMessage",
  "expiredActionTokenSessionExistsMessage",
  "invalidPasswordMinLengthMessage",
  "invalidPasswordMaxLengthMessage",
  "invalidPasswordNotEmailMessage",
  "invalidPasswordHistoryMessage",
  "cookieNotFoundMessage",
  "loginTimeout",
  "expiredCodeMessage",
  "accountDisabledMessage",
  "registrationNotAllowedMessage",
  "clientDisabledMessage",
] as const

/**
 * As mensagens que vêm com "Voltar para o Devkit Produto": tempo esgotado e muitas
 * tentativas (RN-AUT-08, RN-AUT-31). As duas também aparecem na aba que
 * perdeu para outra o login concluído no mesmo navegador, e o Devkit Produto já tem a
 * sessão.
 */
export const backToAppMessageKeys = [
  "loginTimeout",
  "expiredCodeMessage",
  "accountTemporarilyDisabledMessage",
  "accountTemporarilyDisabledMessageTotp",
] as const

export type LoginErrorMessageKey =
  | (typeof knownLoginErrorKeys)[number]
  | (typeof backToAppMessageKeys)[number]
  | "loginErrorGeneric"
