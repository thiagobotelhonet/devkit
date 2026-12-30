import {
  authorizationCodeGrant,
  buildAuthorizationUrl,
  type Configuration,
  calculatePKCECodeChallenge,
  customFetch,
  ResponseBodyError,
  randomNonce,
  randomPKCECodeVerifier,
  randomState,
  refreshTokenGrant,
  type TokenEndpointResponse,
  type TokenEndpointResponseHelpers,
} from "openid-client"
import {
  type AuthConfig,
  AuthConfigError,
  readAuthConfig,
} from "./auth-config.server"
import {
  authCookies,
  expiredCookie,
  readCookie,
  serializeCookie,
} from "./auth-cookies.server"
import { getOidcConfiguration } from "./auth-oidc.server"
import {
  loginErrorPage,
  loginRequired,
  logoutErrorPage,
  problem,
  redirectTo,
  signOutFailed,
} from "./auth-responses.server"
import type { AuthSession, AuthSessionStore } from "./auth-session-store.server"
import {
  callerAddress,
  isSameOriginRequest,
  loggableError,
  loginAttemptOrigin,
  sanitizeReturnTo,
} from "./auth-utils.server"

type TokenResponse = TokenEndpointResponse & TokenEndpointResponseHelpers

/**
 * O fluxo conhece o contrato, nunca uma implementação. O padrão lança exceção,
 * para que a composição ausente falhe alto em vez de perder sessões em silêncio.
 */
function storeNotInstalled(): never {
  throw new Error(
    "No session store installed. Import auth-session-store-composition.server before using the auth flow."
  )
}

let sessionStore: AuthSessionStore = {
  saveLoginAttempt: storeNotInstalled,
  takeLoginAttempt: storeNotInstalled,
  createSession: storeNotInstalled,
  findSession: storeNotInstalled,
  saveSession: storeNotInstalled,
  deleteSession: storeNotInstalled,
  refreshOnce: storeNotInstalled,
}

/** Instala o store com que este servidor roda. Chamado pelo módulo de composição. */
export function storeSessionsWith(store: AuthSessionStore) {
  sessionStore = store
}

const loginAttemptLifetimeSeconds = 10 * 60
const stateFormat = /^[A-Za-z0-9_-]{1,128}$/
/** Renova um pouco antes de o access token vencer, não depois de um 401. */
const refreshMarginMs = 30 * 1000
/** O tempo de sessão ociosa do Keycloak, para resposta sem refresh_expires_in. */
const fallbackSessionSeconds = 30 * 60
/**
 * Quanto a saída espera o Keycloak, e quanto ela pode levar ao todo (descoberta, trava da renovação e a chamada). O app
 * desiste aos 5 segundos (RN-AUT-28): o servidor precisa responder antes, para a falha do Keycloak aparecer como
 * "Não foi possível sair" (RN-AUT-29), e não como falta de conexão.
 */
const endSessionTimeoutMs = 3 * 1000
const logoutDeadlineMs = 4 * 1000
/**
 * Depois de sair, a página de entrada, sem destino, pedindo a senha (RN-AUT-25): se a sessão do Keycloak não pôde ser
 * encerrada aqui (o servidor do front reiniciou, a sessão não tinha refresh token), ela não serve para entrar de novo.
 */
const signedOutPath = "/auth/login?prompt=login"

function callbackUrl(appOrigin: string) {
  return `${appOrigin}/auth/callback`
}

function sessionTokens(tokens: TokenResponse, previous?: AuthSession) {
  const now = Date.now()
  const refreshSeconds = Number(
    tokens.refresh_expires_in ?? fallbackSessionSeconds
  )

  return {
    accessToken: tokens.access_token,
    accessTokenExpiresAt: now + (tokens.expiresIn() ?? 60) * 1000,
    refreshToken: tokens.refresh_token ?? previous?.refreshToken,
    expiresAt: now + refreshSeconds * 1000,
  }
}

function claimText(value: unknown) {
  return typeof value === "string" ? value : undefined
}

export function clearSessionCookie(appOrigin: string) {
  const cookies = authCookies(appOrigin)
  return expiredCookie(cookies.session, {
    sameSite: "Strict",
    secure: cookies.secure,
  })
}

/** `connectionIp` é o endereço da conexão, lido na rota; alimenta a cota por origem. */
export async function startLogin(request: Request, connectionIp?: string) {
  try {
    const search = new URL(request.url).searchParams
    const config = readAuthConfig()
    const oidc = await getOidcConfiguration(config)
    const cookies = authCookies(config.appOrigin)
    const codeVerifier = randomPKCECodeVerifier()
    const attempt = await sessionStore.saveLoginAttempt({
      state: randomState(),
      nonce: randomNonce(),
      codeVerifier,
      returnTo: sanitizeReturnTo(search.get("returnTo")),
      origin: loginAttemptOrigin(
        callerAddress(request.headers, connectionIp, config.trustedProxyIp)
      ),
    })

    const authorizationUrl = buildAuthorizationUrl(oidc, {
      redirect_uri: callbackUrl(config.appOrigin),
      scope: "openid profile email",
      code_challenge: await calculatePKCECodeChallenge(codeVerifier),
      code_challenge_method: "S256",
      state: attempt.state,
      nonce: attempt.nonce,
      // Só `login`: pede a senha mesmo com a sessão do Keycloak viva (RN-AUT-26).
      ...(search.get("prompt") === "login" && { prompt: "login" }),
    })

    // Lax, não Strict: o callback chega como navegação vinda do Keycloak.
    return redirectTo(authorizationUrl.href, [
      serializeCookie(cookies.loginAttempt(attempt.state), attempt.id, {
        sameSite: "Lax",
        secure: cookies.secure,
        maxAgeSeconds: loginAttemptLifetimeSeconds,
      }),
    ])
  } catch (error) {
    return loginFailure(error)
  }
}

export async function completeLogin(request: Request) {
  try {
    const config = readAuthConfig()
    const cookies = authCookies(config.appOrigin)
    const callback = new URL(
      `/auth/callback${new URL(request.url).search}`,
      config.appOrigin
    )
    // O state dá nome ao cookie da tentativa, então só os caracteres de que um
    // state é feito chegam a um nome de cookie; qualquer outra coisa é
    // tentativa desconhecida.
    const state = callback.searchParams.get("state") ?? ""
    const attemptCookie = stateFormat.test(state)
      ? cookies.loginAttempt(state)
      : undefined
    const clearAttempt = attemptCookie
      ? [
          expiredCookie(attemptCookie, {
            sameSite: "Lax",
            secure: cookies.secure,
          }),
        ]
      : []

    if (callback.searchParams.has("error")) {
      console.error(
        "Login refused by the provider:",
        oauthErrorCode(callback.searchParams.get("error"))
      )
      return loginErrorPage(400, loginStepFailedMessage, clearAttempt)
    }

    const attempt = await sessionStore.takeLoginAttempt(
      attemptCookie && readCookie(request, attemptCookie)
    )
    if (!attempt) {
      return redirectTo(`${config.appOrigin}/auth/login`, clearAttempt)
    }

    const oidc = await getOidcConfiguration(config)
    const tokens = await authorizationCodeGrant(oidc, callback, {
      pkceCodeVerifier: attempt.codeVerifier,
      expectedState: attempt.state,
      expectedNonce: attempt.nonce,
      idTokenExpected: true,
    })
    const claims = tokens.claims()
    if (!claims) throw new Error("The token response has no ID token")

    await sessionStore.deleteSession(readCookie(request, cookies.session))
    const session = await sessionStore.createSession({
      ...sessionTokens(tokens),
      subject: claims.sub,
      name: claimText(claims.name),
      email: claimText(claims.email),
    })

    return redirectTo(`${config.appOrigin}${attempt.returnTo}`, [
      ...clearAttempt,
      serializeCookie(cookies.session, session.id, {
        sameSite: "Strict",
        secure: cookies.secure,
      }),
    ])
  } catch (error) {
    return loginFailure(error)
  }
}

/**
 * Encerra a sessão do Keycloak pelo servidor e só depois apaga a do Devkit Produto
 * (RN-AUT-29). Com o Keycloak fora do ar, a sessão fica, e "Tentar de
 * novo" ainda consegue encerrar as duas. Só a sessão deste navegador acaba
 * (RN-AUT-27): o refresh token é o desta sessão.
 *
 * O app chama com `Accept: application/json` e lê `204` ou o
 * `Auth.SignOutFailed` (`502`, ou `500` sem a configuração do login); o
 * formulário da página de falha recebe `303` para a página de entrada ou a
 * própria página de falha de novo.
 */
export async function logout(request: Request) {
  const fromApp = (request.headers.get("accept") ?? "").includes(
    "application/json"
  )
  try {
    const config = readAuthConfig()
    if (!isSameOriginRequest(request, config.appOrigin)) {
      return problem(403, "Acesso negado")
    }

    const sessionId = readCookie(request, authCookies(config.appOrigin).session)
    if (sessionId)
      await withDeadline((signal) => endSession(config, sessionId, signal))

    const clearSession = clearSessionCookie(config.appOrigin)
    if (fromApp) {
      return new Response(null, {
        status: 204,
        headers: { "set-cookie": clearSession, "cache-control": "no-store" },
      })
    }
    return redirectTo(
      `${config.appOrigin}${signedOutPath}`,
      [clearSession],
      303
    )
  } catch (error) {
    const status = error instanceof AuthConfigError ? 500 : 502
    console.error(
      "Logout failed:",
      error instanceof AuthConfigError ? error.message : loggableError(error)
    )
    return fromApp
      ? signOutFailed(status)
      : logoutErrorPage(
          status,
          "Não foi possível concluir a ação. Tente de novo em instantes."
        )
  }
}

/**
 * Roda na mesma trava da renovação: o Keycloak gira o refresh token, e sair
 * com um token que outra chamada acabou de girar encerraria a sessão errada
 * ou falharia. A trava entrega a quem chega depois a operação que já estava
 * pendente; se era uma renovação, a saída entra de novo com o token novo.
 */
async function endSession(
  config: AuthConfig,
  sessionId: string,
  deadline: AbortSignal
) {
  for (let attempt = 0; attempt < 3; attempt++) {
    let ran = false
    await sessionStore.refreshOnce(sessionId, async () => {
      ran = true
      deadline.throwIfAborted()
      const stored = await sessionStore.findSession(sessionId)
      if (!stored) return undefined
      if (stored.refreshToken) {
        await endProviderSession(config, stored.refreshToken, deadline)
      }
      // A pessoa já viu "Não foi possível sair": a sessão fica. Se o Keycloak a encerrou, a próxima renovação é
      // recusada, e a do Devkit Produto sai ali.
      deadline.throwIfAborted()
      await sessionStore.deleteSession(stored.id)
      return undefined
    })
    if (ran) return
  }
  throw new Error("The session kept renewing during logout")
}

/**
 * Desiste depois do prazo da saída e avisa o trabalho pelo `AbortSignal`: a chamada ao Keycloak é cancelada, e a
 * sessão do Devkit Produto não é apagada depois de a pessoa já ter visto "Não foi possível sair" (RN-AUT-29).
 */
function withDeadline<T>(work: (deadline: AbortSignal) => Promise<T>) {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort(new Error("The logout passed its deadline"))
      reject(controller.signal.reason)
    }, logoutDeadlineMs)
  })
  return Promise.race([work(controller.signal), deadline]).finally(() =>
    clearTimeout(timer)
  )
}

/** O `invalid_grant` diz que a sessão do Keycloak já tinha acabado: conta como saída. */
async function endProviderSession(
  config: AuthConfig,
  refreshToken: string,
  deadline: AbortSignal
) {
  const oidc = await getOidcConfiguration(config)
  const endpoint = oidc.serverMetadata().end_session_endpoint
  if (!endpoint) throw new Error("The provider has no end_session_endpoint")

  const send = providerFetch(oidc)
  const response = await send(endpoint, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: refreshToken,
    }).toString(),
    redirect: "manual",
    signal: AbortSignal.any([
      AbortSignal.timeout(endSessionTimeoutMs),
      deadline,
    ]),
  })
  if (response.status === 400 && (await isInvalidGrant(response))) return
  if (!response.bodyUsed) await response.body?.cancel()
  if (response.ok) return
  throw new Error(`The provider answered the logout with ${response.status}`)
}

async function isInvalidGrant(response: Response) {
  const body: unknown = await response.json().catch(() => undefined)
  return (
    typeof body === "object" &&
    body !== null &&
    "error" in body &&
    body.error === "invalid_grant"
  )
}

/** O fetch da descoberta, que alcança o Keycloak pelo endereço de rede no desenvolvimento. */
function providerFetch(oidc: Configuration) {
  const custom = oidc[customFetch]
  return (url: string, init: RequestInit) =>
    custom
      ? custom(url, init as Parameters<typeof custom>[1])
      : fetch(url, init)
}

/** Quem entrou, como o provedor informou à sessão. Renova o token no caminho. */
export async function sessionUser(request: Request) {
  try {
    const config = readAuthConfig()
    const session = await currentSession(request)
    if (!session) return loginRequired([clearSessionCookie(config.appOrigin)])

    return Response.json(
      { name: session.name ?? "", email: session.email ?? "" },
      { headers: { "cache-control": "no-store" } }
    )
  } catch (error) {
    return unavailable(error)
  }
}

/**
 * Renova os tokens da sessão no provedor. Roda dentro do `refreshOnce`, então
 * duas renovações nunca acontecem ao mesmo tempo: o Keycloak gira o refresh
 * token, e uma segunda rotação encerra a sessão.
 *
 * Nada volta quando o provedor recusou, e só então a sessão local sai; um
 * provedor inalcançável lança exceção, porque mandar a pessoa para um login
 * que também está fora não resolve nada.
 */
export async function renewSession(session: AuthSession) {
  const config = readAuthConfig()

  return sessionStore.refreshOnce(session.id, async () => {
    // Lê de novo dentro da trava: outra chamada pode ter renovado nesse meio
    // tempo, e girar um refresh token já girado encerra a sessão.
    const stored = await sessionStore.findSession(session.id)
    if (!stored) return undefined
    if (stored.accessToken !== session.accessToken) return stored

    if (!stored.refreshToken) {
      await sessionStore.deleteSession(stored.id)
      return undefined
    }

    try {
      const oidc = await getOidcConfiguration(config)
      const tokens = await refreshTokenGrant(oidc, stored.refreshToken)
      const renewed = { ...stored, ...sessionTokens(tokens, stored) }
      await sessionStore.saveSession(renewed)
      return renewed
    } catch (error) {
      if (error instanceof ResponseBodyError) {
        await sessionStore.deleteSession(stored.id)
        return undefined
      }
      throw error
    }
  })
}

/**
 * A sessão da requisição, com um access token ainda bom por um tempo, ou nada
 * quando ela acabou (saída em outro lugar, tempo ocioso, acesso revogado).
 */
export async function currentSession(request: Request) {
  const config = readAuthConfig()
  const session = await sessionStore.findSession(
    readCookie(request, authCookies(config.appOrigin).session)
  )
  if (!session) return undefined

  if (session.accessTokenExpiresAt - refreshMarginMs > Date.now()) {
    return session
  }

  return renewSession(session)
}

/** A página nunca cita a configuração do servidor nem o provedor: isso vai para o log do servidor. */
const loginUnavailableMessage =
  "Não foi possível entrar agora. Tente de novo em instantes."
const loginStepFailedMessage =
  "Não foi possível concluir o login. Volte ao login e tente de novo."

function loginFailure(error: unknown) {
  if (error instanceof AuthConfigError) {
    console.error(error.message)
    return loginErrorPage(500, loginUnavailableMessage)
  }

  console.error("Login failed:", loggableError(error))
  return loginErrorPage(502, loginUnavailableMessage)
}

/**
 * Os códigos de erro do OAuth (RFC 6749, 4.1.2.1) são palavras minúsculas
 * unidas por sublinhado. O parâmetro vem do endereço, então qualquer outra
 * coisa vai para o log como marca: poderia forjar linhas no log.
 */
function oauthErrorCode(value: string | null) {
  return value && /^[a-z_]{1,64}$/.test(value) ? value : "(out of format)"
}

/**
 * Para as chamadas de quem já entrou: sem detail, e o app mostra o texto dele.
 * Sem a configuração do login nenhuma sessão vale, então a resposta é a de
 * sessão terminada: a guarda vai ao login, que mostra "Não foi possível
 * entrar" (RN-AUT-30). O nome da variável fica só no log do servidor.
 */
export function unavailable(error: unknown) {
  if (error instanceof AuthConfigError) {
    console.error(error.message)
    return loginRequired()
  }

  console.error("Auth server unavailable:", loggableError(error))
  return problem(502, "Serviço indisponível")
}
