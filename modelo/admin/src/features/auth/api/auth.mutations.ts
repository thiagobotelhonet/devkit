import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useRouter } from "@tanstack/react-router"
import { useCallback, useEffect, useRef } from "react"
import { toast } from "sonner"
import { errorMessage, serverFailureMessage } from "@/shared/api/client"
import {
  authClient,
  isLeavingToSignIn,
  SignOutConnectionError,
  SignOutFailedError,
  SignOutRefusedError,
} from "./auth.navigation"
import {
  discardSession,
  isSigningOut,
  sanitizeReturnTo,
  signOutMutationKey,
  startSignIn,
} from "./auth.services"
import { announceSignOut, onSignOutInAnotherTab } from "./auth.tabs"

const connectionWarning =
  "Não foi possível conectar ao Devkit Produto. Verifique sua internet e tente de novo."

/*
 * Sair sem confirmação (RN-AUT-25). O cache e as outras abas só mudam depois de o BFF encerrar a sessão dele e a do
 * Keycloak: sem conexão, a tela fica como estava e aparece o aviso (RN-AUT-28, SEG-05, SEG-06). Com a falha do
 * Keycloak, vai para "Não foi possível sair", cujo "Tentar de novo" é esta mesma saída (RN-AUT-29). Depois de sair, o
 * login pede a senha. Um segundo clique enquanto a saída corre não faz nada.
 */
export function useSignOut() {
  const queryClient = useQueryClient()
  const router = useRouter()
  const running = useRef(false)
  const mutation = useMutation({
    mutationKey: signOutMutationKey,
    mutationFn: async () => {
      await authClient().signOut()
      announceSignOut()
      await discardSession(queryClient)
      await startSignIn({ returnTo: "/", prompt: "login" })
    },
    onError: (error) => {
      if (error instanceof SignOutFailedError) {
        void router.navigate({ to: "/saida", replace: true })
        return
      }
      /* Sem conexão, não relê nada: a releitura falharia por rede, e a página de erro tiraria o aviso e a tela
         (RN-AUT-28). Nos outros casos, um fim de sessão visto durante a saída pode ter sido ignorado: a guarda
         confere a sessão de novo e, se ela acabou, vai ao login (RN-AUT-22). */
      if (!(error instanceof SignOutConnectionError)) void router.invalidate()
      /* A recusa do próprio servidor não é falta de conexão. */
      toast.error(
        error instanceof SignOutConnectionError
          ? connectionWarning
          : error instanceof SignOutRefusedError
            ? serverFailureMessage.action
            : errorMessage(error, "action")
      )
    },
    onSettled: () => {
      running.current = false
    },
  })
  const { mutate, isPending } = mutation
  const signOut = useCallback(() => {
    if (running.current) return
    running.current = true
    mutate()
  }, [mutate])
  return { signOut, isPending }
}

/* A saída numa aba encerrou a sessão para todas: as outras limpam o cache e vão
   direto à página de entrada, pedindo a senha de novo, de volta à página que
   mostravam (RN-AUT-26, SEG-06). */
export function useLeaveOnSignOutElsewhere() {
  const queryClient = useQueryClient()
  const router = useRouter()
  useEffect(
    () =>
      onSignOutInAnotherTab(() => {
        /* Esta aba também está saindo: o destino é o da saída dela. */
        if (isSigningOut(queryClient) || isLeavingToSignIn()) return
        const returnTo = sanitizeReturnTo(router.state.location.href)
        void discardSession(queryClient).then(() =>
          startSignIn({ returnTo, prompt: "login" })
        )
      }),
    [queryClient, router]
  )
}
