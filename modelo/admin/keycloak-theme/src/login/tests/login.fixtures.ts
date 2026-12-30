import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { act } from "@testing-library/react"
import { onTestFinished } from "vitest"

export type Translations = Record<string, Record<string, string>>

/**
 * O argumento de `withCustomTranslations` avaliado sozinho, como o Keycloakify
 * faz no build para gerar os messages_*.properties que o servidor usa. Um
 * import ou um spread ali falha nesta avaliação, e no build o tema perde todas
 * as traduções sem erro (só um aviso).
 */
export function translationsAsTheBuildReadsThem(): Translations {
  // O Vitest roda de `admin/`; no jsdom, o import.meta.url não é `file:`.
  const source = readFileSync(
    resolve(process.cwd(), "keycloak-theme/src/login/login.i18n.ts"),
    "utf-8"
  )
  const start =
    source.indexOf(".withCustomTranslations(") +
    ".withCustomTranslations(".length
  const end = source.lastIndexOf(")", source.indexOf(".build()"))
  return new Function(`return (${source.slice(start, end)})`)() as Translations
}

/**
 * Captura os envios de formulário da página. O ouvinte fica no `document`, e o
 * React trata o evento antes, no contêiner: `wasPrevented` diz se a página
 * segurou o envio. Depois de anotar, o ouvinte segura o envio também, porque o
 * jsdom não navega e reclamaria no console.
 *
 * Os dados são montados como o navegador monta: com o botão que enviou, se ele ainda é do formulário, e
 * depois de o React redesenhar a página. Ler `data` antes disso falha o teste.
 */
/** A página volta pelo cache do navegador, como no botão Voltar depois de um envio. */
export function restorePageFromCache() {
  act(() => {
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true })
    )
  })
}

export function watchFormSubmits() {
  const submits: { wasPrevented: boolean; readonly data: FormData }[] = []
  function record(event: SubmitEvent) {
    const form = event.target as HTMLFormElement
    let data: FormData | undefined
    submits.push({
      wasPrevented: event.defaultPrevented,
      get data() {
        if (data === undefined) {
          throw new Error("Dados do envio lidos antes do redesenho.")
        }
        return data
      },
    })
    event.preventDefault()
    queueMicrotask(() => {
      const submitter = event.submitter as HTMLButtonElement | null
      data = new FormData(form, submitter?.form === form ? submitter : null)
    })
  }
  document.addEventListener("submit", record)
  onTestFinished(() => document.removeEventListener("submit", record))
  return submits
}
