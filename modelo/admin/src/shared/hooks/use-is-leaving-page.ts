import { type AnyRouter, useRouter } from "@tanstack/react-router"
import { useCallback } from "react"

/*
 * Diz se a pessoa já clicou para outra página, que ainda está carregando. Quem muda o endereço com atraso pergunta antes:
 * mudar agora cancelaria o clique. Fora do roteador (a peça sozinha, num teste), ninguém está saindo.
 */
export function useIsLeavingPage() {
  const router: AnyRouter | undefined = useRouter({ warn: false })
  return useCallback(() => {
    if (!router) return false
    const { location, resolvedLocation } = router.state
    return location.pathname !== resolvedLocation?.pathname
  }, [router])
}
