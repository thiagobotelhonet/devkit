import type { QueryClient } from "@tanstack/react-query"
import { HTTPError } from "ky"
import {
  handlesUnauthorized,
  isLoginRequired,
  requestJson,
} from "@/shared/api/client"
import { type Session, userSchema } from "../types/auth.schemas"
import {
  authClient,
  markLeavingToSignIn,
  type SignInOptions,
} from "./auth.navigation"

const placeholderOrigin = "http://devkit-produto.invalid"
/* As rotas do login, e a página da saída que falhou, que não serve de destino depois de entrar (RN-AUT-26). */
const authPaths = ["/login", "/auth", "/saida"]

/* Só um caminho deste app (sem redirecionamento aberto), nunca as rotas de entrada (sem laço). */
export function sanitizeReturnTo(value: string | null | undefined) {
  if (!value?.startsWith("/") || value.startsWith("//") || value.includes("\\"))
    return "/"

  const url = new URL(value, placeholderOrigin)
  /* O router compara caminhos sem diferenciar maiúsculas. */
  const pathname = url.pathname.toLowerCase()
  if (
    url.origin !== placeholderOrigin ||
    pathname.startsWith("//") ||
    authPaths.some(
      (path) => pathname === path || pathname.startsWith(`${path}/`)
    )
  )
    return "/"

  return `${url.pathname}${url.search}${url.hash}`
}

export async function fetchSession(signal?: AbortSignal): Promise<Session> {
  try {
    const user = await requestJson(userSchema, "identity/users/me", {
      signal,
      context: handlesUnauthorized,
    })
    return { status: "signed-in", user }
  } catch (error) {
    if (error instanceof HTTPError && error.response.status === 401) {
      /* O BFF diz que a sessão acabou; qualquer outro 401 é a API recusando a conta (API-16). */
      return isLoginRequired(error.response)
        ? { status: "signed-out" }
        : { status: "no-access" }
    }
    throw error
  }
}

export function startSignIn({ returnTo, prompt }: SignInOptions) {
  if (!markLeavingToSignIn(prompt)) return Promise.resolve()
  return authClient().signIn({ returnTo: sanitizeReturnTo(returnTo), prompt })
}

/* Para a guarda: sai para a página de entrada sem desenhar a tela, e a rota nunca continua (RN-AUT-02). */
export async function leaveToSignIn(options: SignInOptions): Promise<never> {
  await startSignIn(options)
  return new Promise<never>(() => {})
}

/* A chave da saída no cache de mutações: o estado "saindo" vem dela, sem marca guardada à parte (EST-03). */
export const signOutMutationKey = ["auth", "sign-out"] as const

/*
 * A saída desta aba está em andamento. Uma consulta que chega ao BFF depois de ele apagar a sessão recebe o 401 de
 * sessão terminada, e outra aba pode avisar que saiu; enquanto isto vale, esses avisos são da saída, e o destino
 * continua o dela (RN-AUT-20).
 */
export function isSigningOut(queryClient: QueryClient) {
  return queryClient.isMutating({ mutationKey: signOutMutationKey }) > 0
}

/* Encerra a sessão só nesta aba; o BFF já descartou a dele (SEG-05). */
export async function discardSession(queryClient: QueryClient) {
  await queryClient.cancelQueries()
  queryClient.clear()
}
