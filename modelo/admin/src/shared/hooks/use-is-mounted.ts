import { useCallback, useEffect, useRef } from "react"

/* Diz, quando a gravação termina, se a pessoa ainda está na tela: quem saiu não é puxado de volta. */
export function useIsMounted() {
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  return useCallback(() => mounted.current, [])
}
