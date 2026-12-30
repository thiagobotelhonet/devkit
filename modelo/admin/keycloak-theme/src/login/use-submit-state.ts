import {
  type FormEvent,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react"

/**
 * Chama `restore` quando a página volta pelo cache do navegador (botão Voltar
 * depois de um envio), para o estado de "enviando" não ficar preso.
 */
function usePageRestore(restore: () => void) {
  const onRestore = useEffectEvent(restore)
  useEffect(() => {
    function release(event: PageTransitionEvent) {
      if (event.persisted) onRestore()
    }
    window.addEventListener("pageshow", release)
    return () => window.removeEventListener("pageshow", release)
  }, [])
}

/** Estado de envio de um formulário de um botão só, liberado na volta pelo cache. */
export function useSubmitting() {
  const [isSubmitting, setIsSubmitting] = useState(false)
  usePageRestore(() => setIsSubmitting(false))
  return [isSubmitting, setIsSubmitting] as const
}

/**
 * Estado do envio de um formulário com "Cancelar" de uma ação pedida pelo
 * Devkit Produto (`cancel-aia`). O primeiro envio passa e os seguintes são barrados
 * até a página mudar. O "Cancelar" não recebe `disabled`, para o `cancel-aia`
 * ir no envio; ele fica
 * `aria-disabled`. A intenção de cancelar é marcada no clique, que vem antes
 * do envio, sem depender do `submitter`, que navegador antigo não tem.
 */
export function useSubmitState() {
  // O ref barra o segundo envio antes do redesenho; o estado desenha os botões.
  const sent = useRef<"save" | "cancel" | undefined>(undefined)
  const cancelling = useRef(false)
  const [submitting, setSubmitting] = useState<"save" | "cancel">()

  usePageRestore(() => {
    sent.current = undefined
    cancelling.current = false
    setSubmitting(undefined)
  })

  return {
    isSaving: submitting === "save",
    isBusy: submitting !== undefined,
    onSubmit: (event: FormEvent<HTMLFormElement>) => {
      if (sent.current !== undefined) {
        event.preventDefault()
        return
      }
      sent.current = cancelling.current ? "cancel" : "save"
      cancelling.current = false
      setSubmitting(sent.current)
    },
    onCancelClick: () => {
      if (sent.current === undefined) cancelling.current = true
    },
  }
}
