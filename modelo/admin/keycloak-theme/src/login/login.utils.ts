import {
  backToAppMessageKeys,
  knownLoginErrorKeys,
  type LoginErrorMessageKey,
} from "./login-error-messages"

type MessageText = (key: LoginErrorMessageKey) => string

export function toPlainText(html: string): string {
  return (
    new DOMParser().parseFromString(html, "text/html").body.textContent ?? ""
  )
}

/**
 * Primeiro endereço preenchido da lista. O tipo promete os campos de `url` em
 * toda página, mas a página sem sessão de autenticação os recebe vazios.
 */
export function firstFilledUrl(
  ...candidates: (string | undefined)[]
): string | undefined {
  return candidates.find(
    (candidate) => candidate !== undefined && candidate.trim() !== ""
  )
}

/**
 * Compara o texto que o Keycloak mandou com a tradução do tema. Na tradução,
 * `{0}` é o valor que o Keycloak põe no lugar, como o número da política de
 * senha.
 */
function matchesTranslation(text: string, translation: string): boolean {
  const pattern = translation
    .split(/\{\d+\}/)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join(".+")
  return new RegExp(`^${pattern}$`).test(text)
}

/**
 * O texto de uma mensagem de erro do Keycloak. Ele manda a mensagem já
 * resolvida, sem a chave: ela só aparece como veio quando é um dos textos que o
 * tema traduziu. Qualquer outra, inclusive em inglês, vira o texto genérico
 * (RN-AUT-31).
 */
export function loginErrorMessage(
  summary: string,
  msgStr: MessageText
): string {
  const text = summary.trim()
  return text !== "" &&
    knownLoginErrorKeys.some((key) => matchesTranslation(text, msgStr(key)))
    ? text
    : msgStr("loginErrorGeneric")
}

type AppExitContext = {
  url: { loginRestartFlowUrl: string }
  properties: { DEVKIT_PRODUTO_WEB_ORIGIN: string }
}

type LoginExitContext = {
  url: { loginUrl: string }
  properties: { DEVKIT_PRODUTO_WEB_ORIGIN: string }
}

/**
 * Caminho de volta ao login nas páginas sem formulário: o endereço que o
 * Keycloak manda na página e, na falta dele, o início do Devkit Produto, que pede o
 * login de novo.
 */
export function loginExitUrl(kcContext: LoginExitContext): string | undefined {
  return firstFilledUrl(
    kcContext.url.loginUrl,
    kcContext.properties.DEVKIT_PRODUTO_WEB_ORIGIN
  )
}

/**
 * Volta para um login novo, nas páginas em que a sessão de login do Keycloak
 * pode já ter acabado: o início do Devkit Produto e, sem ele, o `loginUrl` da página.
 * Depois da senha nova salva, o `loginUrl` aponta para a sessão encerrada e
 * cairia em "ative os cookies".
 */
export function freshLoginUrl(kcContext: LoginExitContext): string | undefined {
  return firstFilledUrl(
    kcContext.properties.DEVKIT_PRODUTO_WEB_ORIGIN,
    kcContext.url.loginUrl
  )
}

/**
 * As saídas da página de erro, que só aparece com o fluxo de login já
 * quebrado: a volta abre um login novo. Com tempo esgotado e muitas
 * tentativas, a saída é "Voltar para o Devkit Produto", sozinha, porque as duas
 * levariam ao mesmo endereço.
 */
export function errorPageExits(
  text: string,
  msgStr: MessageText,
  kcContext: LoginExitContext & AppExitContext
): { appHref: string | undefined; loginHref: string | undefined } {
  const appHref = backToAppUrl(text, msgStr, kcContext)
  return {
    appHref,
    loginHref: appHref === undefined ? freshLoginUrl(kcContext) : undefined,
  }
}

/**
 * "Voltar para o Devkit Produto", oferecido junto do aviso de tempo esgotado e do de
 * muitas tentativas (RN-AUT-08, RN-AUT-31). Leva ao endereço inicial do Devkit Produto,
 * da `DEVKIT_PRODUTO_WEB_ORIGIN` do Keycloak. Sem ela, leva ao reinício do login, que é
 * falha de configuração.
 */
export function backToAppUrl(
  text: string,
  msgStr: MessageText,
  kcContext: AppExitContext
): string | undefined {
  const trimmed = text.trim()
  return backToAppMessageKeys.some((key) => msgStr(key) === trimmed)
    ? firstFilledUrl(
        kcContext.properties.DEVKIT_PRODUTO_WEB_ORIGIN,
        kcContext.url.loginRestartFlowUrl
      )
    : undefined
}
