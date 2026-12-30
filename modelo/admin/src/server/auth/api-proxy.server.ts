import { limitRequestBody } from "srvx/body-limit"
import { readAuthConfig } from "./auth-config.server"
import {
  clearSessionCookie,
  currentSession,
  renewSession,
  unavailable,
} from "./auth-flow.server"
import { loginRequired, problem } from "./auth-responses.server"
// Instala o store de sessões com que o fluxo de login roda.
import "./auth-session-store-composition.server"
import type { AuthSession } from "./auth-session-store.server"
import {
  apiTarget,
  callerAddress,
  forwardedRequestHeaders,
  forwardedResponseHeaders,
  isSameOriginRequest,
  loggableError,
} from "./auth-utils.server"

const apiTimeoutMs = 30 * 1000

/** O mesmo limite da API (`MaxRequestBodySize`): o corpo inteiro passa pela memória deste servidor. */
const maxBodyBytes = 1024 * 1024
const notActiveAccountCode = "Identity.LocalAccountNotActive"

/**
 * Leva a chamada do navegador à API com o access token da sessão; o navegador
 * só tem o cookie da sessão. O `connectionIp` é lido pela rota, para que isto
 * continue chamável de um teste simples.
 */
export async function proxyToApi(
  request: Request,
  splat: string,
  connectionIp?: string
) {
  try {
    const config = readAuthConfig()
    const changesData = request.method !== "GET" && request.method !== "HEAD"

    if (changesData && !isSameOriginRequest(request, config.appOrigin)) {
      return problem(403, "Acesso negado")
    }

    const session = await currentSession(request)
    if (!session) return loginRequired([clearSessionCookie(config.appOrigin)])

    const target = apiTarget(config.apiUrl, splat, new URL(request.url).search)
    if (!target) return problem(400, "Requisição inválida")

    const callerIp = callerAddress(
      request.headers,
      connectionIp,
      config.trustedProxyIp
    )
    return await forward(request, target, session, changesData, callerIp)
  } catch (error) {
    return unavailable(error)
  }
}

/**
 * Envia a chamada e, num 401, renova o token e envia mais uma vez: a API também
 * recusa um token que mandaram parar de aceitar, e isso só aparece como este
 * 401. Repetir é seguro porque a autenticação é recusada antes de a API tratar
 * a requisição. A conta sem vínculo local ativo diz isso com o próprio código;
 * outro token não mudaria nada, então esse 401 volta sem renovação.
 */
async function forward(
  request: Request,
  target: URL,
  session: AuthSession,
  withBody: boolean,
  callerIp?: string
) {
  const body = withBody ? await readBody(request) : undefined
  if (body === null) {
    return problem(413, "Conteúdo muito grande", undefined, {
      detail: "O que você enviou passa do limite de 1 MB.",
    })
  }

  const send = (accessToken: string) =>
    callApi(request, target, accessToken, body, callerIp)

  const first = await send(session.accessToken)
  if (first.status !== 401 || (await isNotActiveAccount(first))) {
    return answer(first)
  }

  // A primeira resposta não é a que volta, e a renovação pode lançar exceção:
  // cancele o stream agora, senão ele vaza por esse caminho.
  await first.body?.cancel()

  const renewed = await renewSession(session)
  if (!renewed) {
    return loginRequired([clearSessionCookie(readAuthConfig().appOrigin)])
  }

  return answer(await send(renewed.accessToken))
}

/** `null` quando passa do limite, declarado no cabeçalho ou contado na leitura. */
async function readBody(request: Request) {
  const tooLarge = new Error()
  try {
    return await limitRequestBody(request, maxBodyBytes, {
      createError: () => tooLarge,
    }).arrayBuffer()
  } catch (error) {
    if (error === tooLarge) return null
    throw error
  }
}

async function isNotActiveAccount(response: Response) {
  const body: unknown = await response
    .clone()
    .json()
    .catch(() => undefined)
  return (
    typeof body === "object" &&
    body !== null &&
    "code" in body &&
    body.code === notActiveAccountCode
  )
}

async function callApi(
  request: Request,
  target: URL,
  accessToken: string,
  body: ArrayBuffer | undefined,
  callerIp?: string
) {
  try {
    return await fetch(target, {
      method: request.method,
      headers: forwardedRequestHeaders(request.headers, accessToken, callerIp),
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(apiTimeoutMs),
    })
  } catch (error) {
    console.error("API unavailable:", loggableError(error))
    if (neverLeft(error)) {
      return problem(502, "Serviço indisponível", undefined, {
        detail: connectionFailedMessage,
      })
    }
    // Uma gravação pode ter chegado à API antes de a conexão cair, então a
    // resposta leva o código da API para gravação não confirmada: o app pede
    // para conferir o registro, nunca para enviar de novo.
    return body === undefined
      ? problem(502, "Serviço indisponível")
      : problem(502, "Resultado não confirmado", undefined, {
          code: "CommitOutcomeUnknown",
        })
  }
}

const connectionFailedMessage =
  "Não foi possível conectar ao servidor. Tente de novo em instantes."

/**
 * Falhas antes de a requisição sair deste servidor: nada foi enviado, então
 * nada foi gravado. Qualquer outra pode ter chegado à API.
 */
const failuresBeforeSending = new Set([
  "ENOTFOUND",
  "EAI_AGAIN",
  "ECONNREFUSED",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "UND_ERR_CONNECT_TIMEOUT",
  "CERT_HAS_EXPIRED",
  "DEPTH_ZERO_SELF_SIGNED_CERT",
  "SELF_SIGNED_CERT_IN_CHAIN",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "ERR_TLS_CERT_ALTNAME_INVALID",
])

function neverLeft(error: unknown) {
  const cause = error instanceof Error ? error.cause : undefined
  return (
    typeof cause === "object" &&
    cause !== null &&
    "code" in cause &&
    typeof cause.code === "string" &&
    failuresBeforeSending.has(cause.code)
  )
}

function answer(upstream: Response) {
  const headers = forwardedResponseHeaders(upstream.headers)
  /* O navegador não guarda o dado de quem entrou: guardado, ele continuaria lá depois de sair. */
  headers.set("cache-control", "no-store")
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers,
  })
}
