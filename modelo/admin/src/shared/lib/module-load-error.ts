import { onlineManager } from "@tanstack/react-query"
import { appConfig } from "@/config/app"

/**
 * Começo das mensagens de falha ao baixar código. As três primeiras são as que
 * o `isModuleNotFoundError` do `@tanstack/router-core` reconhece (Chrome e
 * Edge, Firefox, Safari); a função não é exportada pelo `@tanstack/react-router`.
 * A última é a do `preload` do Vite quando o CSS da tela não carrega.
 */
const moduleLoadMessages = [
  "Failed to fetch dynamically imported module",
  "error loading dynamically imported module",
  "Importing a module script failed",
  "Unable to preload CSS for",
]

const cssFailurePrefix = "Unable to preload CSS for "

/** A marca que o `lazyRouteComponent` do roteador lê antes de recarregar a página. */
const routerReloadPrefix = "tanstack_router_reload:"

/** As marcas que este guarda gravou sem rede, para apagar só as dele. */
const marksKey = `${appConfig.storageKey}.moduleLoadMarks`

export function isModuleLoadError(error: unknown): error is Error {
  return (
    error instanceof Error &&
    moduleLoadMessages.some((start) => error.message.startsWith(start))
  )
}

/**
 * Sem rede, a falha ao baixar o código de uma tela não pode recarregar a
 * página: a recarga levaria à página de erro do navegador, que continua lá
 * depois que a rede volta. O roteador recarrega uma vez por
 * mensagem, a menos que a marca dele já exista; marcar antes evita a recarga, e
 * a falha chega à tela de falha (`ErrorPage`). Com rede, nada é marcado: a
 * recarga é o que recupera a tela depois de um deploy.
 *
 * Quando a rede volta, as marcas saem, e o CSS que falhou é pedido de novo: o
 * `preload` do Vite não pede duas vezes a mesma folha de estilo, e o
 * componente apareceria sem estilo (DB-WEB-15).
 */
export function installModuleLoadGuard(win: Window = window) {
  const failedStyles = new Set<string>()

  function readMarks(): string[] {
    try {
      const stored = win.sessionStorage.getItem(marksKey)
      const parsed: unknown = stored ? JSON.parse(stored) : []
      return Array.isArray(parsed)
        ? parsed.filter((key): key is string => typeof key === "string")
        : []
    } catch {
      return []
    }
  }

  function onPreloadError(event: Event) {
    if (onlineManager.isOnline()) return
    const error = (event as Event & { payload?: unknown }).payload
    if (!isModuleLoadError(error)) return
    if (error.message.startsWith(cssFailurePrefix)) {
      failedStyles.add(error.message.slice(cssFailurePrefix.length))
    }
    const key = `${routerReloadPrefix}${error.message}`
    try {
      win.sessionStorage.setItem(key, "1")
      win.sessionStorage.setItem(
        marksKey,
        JSON.stringify([...new Set([...readMarks(), key])])
      )
    } catch {
      // Sem sessionStorage, o roteador também não consegue marcar nem recarregar.
    }
  }

  function retryStyles() {
    for (const href of failedStyles) {
      const failed = [
        ...win.document.querySelectorAll<HTMLLinkElement>(
          'link[rel="stylesheet"]'
        ),
      ].find((link) => link.href === href)
      const link = win.document.createElement("link")
      link.rel = "stylesheet"
      link.href = href
      if (failed) failed.replaceWith(link)
      else win.document.head.append(link)
    }
    failedStyles.clear()
  }

  function unmark() {
    try {
      for (const key of readMarks()) win.sessionStorage.removeItem(key)
      win.sessionStorage.removeItem(marksKey)
    } catch {
      // Nada a desfazer.
    }
  }

  // Uma página que morreu sem rede (F5, aba fechada) deixa as marcas para
  // trás: com rede, elas desligariam a recarga depois de um deploy.
  if (onlineManager.isOnline()) unmark()
  win.addEventListener("vite:preloadError", onPreloadError)
  const unsubscribe = onlineManager.subscribe((online) => {
    if (!online) return
    unmark()
    retryStyles()
  })

  return () => {
    win.removeEventListener("vite:preloadError", onPreloadError)
    unsubscribe()
  }
}
