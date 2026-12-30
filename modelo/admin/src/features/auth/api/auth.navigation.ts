import { oneTabAtATime } from "./auth.tabs"

export type SignInOptions = {
  returnTo: string
  /* `login` pede a senha mesmo com a sessão do Keycloak viva (RN-AUT-22, RN-AUT-26). */
  prompt?: "login"
}

export type AuthClient = {
  /* Sai para o login do Keycloak; só termina se a página voltar do cache do navegador. */
  signIn(options: SignInOptions): Promise<void>
  /* Termina depois de o BFF encerrar a sessão dele e a do Keycloak. Sem conexão, lança `SignOutConnectionError`. */
  signOut(): Promise<void>
}

/* A saída não chegou ao servidor do Devkit Produto: a sessão continua, e nada muda na tela (RN-AUT-28). */
export class SignOutConnectionError extends Error {
  constructor() {
    super("Sign-out did not reach the server")
    this.name = "SignOutConnectionError"
  }
}

/* O servidor do Devkit Produto respondeu, mas não conseguiu encerrar a sessão do Keycloak, e a sessão continua (RN-AUT-29). */
export class SignOutFailedError extends Error {
  constructor() {
    super("The provider did not end the session")
    this.name = "SignOutFailedError"
  }
}

/* O servidor do Devkit Produto recusou a saída (por exemplo, a origem do pedido); a sessão continua. */
export class SignOutRefusedError extends Error {
  constructor(readonly status: number) {
    super(`The server refused the sign-out with ${status}`)
    this.name = "SignOutRefusedError"
  }
}

const signOutTimeoutMs = 5_000
/* O código com que o BFF diz que respondeu, mas o Keycloak não encerrou a sessão (RN-AUT-29). */
const signOutFailedCode = "Auth.SignOutFailed"

/*
 * Só termina se a página voltar do cache de voltar e avançar do navegador. Essa página estava parada na guarda, a
 * caminho do login: recarregar roda a guarda de novo e vai à página de entrada (RN-AUT-02).
 */
function leaveFor(go: () => void) {
  return new Promise<void>((resolve) => {
    window.addEventListener(
      "pageshow",
      (event) => {
        if (event.persisted) window.location.reload()
        resolve()
      },
      { once: true }
    )
    go()
  })
}

export function signInUrl({ returnTo, prompt }: SignInOptions) {
  const search = new URLSearchParams({ returnTo })
  if (prompt) search.set("prompt", prompt)
  return `/auth/login?${search}`
}

/* O ProblemDetails do próprio BFF; outra resposta (HTML de um proxy da borda, corpo vazio) não veio dele. */
async function problemCode(response: Response) {
  if (
    !response.headers.get("content-type")?.includes("application/problem+json")
  )
    return undefined
  const body: unknown = await response.json().catch(() => undefined)
  if (typeof body !== "object" || body === null) return undefined
  return "code" in body && typeof body.code === "string" ? body.code : ""
}

/* O navegador nunca vê token: o BFF guarda os tokens e responde com um cookie HttpOnly (SEG-01). */
export const bffAuthClient: AuthClient = {
  signIn(options) {
    const url = signInUrl(options)
    /* Troca a entrada do histórico: o voltar do Keycloak vai à página de antes do Devkit Produto, e não a uma página do
       Devkit Produto que mandaria de novo ao login. Uma aba por vez (RN-AUT-26). */
    return oneTabAtATime(() => leaveFor(() => window.location.replace(url)))
  },
  async signOut() {
    let response: Response
    try {
      /* O `fetch` de mesma origem leva o Origin que o BFF confere (SEG-05). */
      response = await fetch("/auth/logout", {
        method: "POST",
        headers: { accept: "application/json" },
        credentials: "same-origin",
        signal: AbortSignal.timeout(signOutTimeoutMs),
      })
    } catch {
      throw new SignOutConnectionError()
    }
    if (response.status === 204) return
    const code = await problemCode(response)
    if (code === signOutFailedCode) throw new SignOutFailedError()
    if (code !== undefined) throw new SignOutRefusedError(response.status)
    /* Outra resposta não veio do BFF (proxy da borda com o servidor fora do ar). */
    throw new SignOutConnectionError()
  },
}

let current: AuthClient = bffAuthClient

/*
 * A ida ao login que acabou de começar. Uma segunda ida enquanto a página sai (o aviso de outra aba e, logo depois, o
 * 401 de uma consulta que relê) recarregaria a página de entrada com a pessoa já entrando (RN-AUT-26). Por alguns
 * segundos, a segunda ida é ignorada, salvo se ela pedir a senha e a primeira não: essa passa na frente. A marca vence
 * sozinha, para uma ida cancelada (Esc, aviso de saída da página) não impedir a próxima.
 */
const leavingWindowMs = 3_000
let leaving: { at: number; prompt?: "login" } | undefined

export function isLeavingToSignIn() {
  return leaving !== undefined && Date.now() - leaving.at < leavingWindowMs
}

/* Marca a ida ao login e diz se ela deve acontecer. */
export function markLeavingToSignIn(prompt: SignInOptions["prompt"]) {
  if (
    isLeavingToSignIn() &&
    (leaving?.prompt === "login" || prompt !== "login")
  )
    return false
  leaving = { at: Date.now(), prompt }
  return true
}

/* Trocar o cliente (a simulação, os testes) também esquece a ida ao login em andamento. */
export function setAuthClient(client: AuthClient) {
  current = client
  leaving = undefined
}

export function authClient(): AuthClient {
  return current
}
