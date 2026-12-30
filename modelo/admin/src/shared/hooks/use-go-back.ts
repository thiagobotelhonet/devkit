import { useCanGoBack, useRouter } from "@tanstack/react-router"

/* Volta à página de onde a pessoa veio, com os filtros que ela tinha. Quem abriu o endereço direto não tem para onde
   voltar aqui dentro: vai para o `fallback`. */
export function useGoBack(fallback: () => void) {
  const router = useRouter()
  const canGoBack = useCanGoBack()
  return () => {
    if (canGoBack) router.history.back()
    else fallback()
  }
}
