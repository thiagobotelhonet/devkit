import { onlineManager } from "@tanstack/react-query"
import { lazyRouteComponent } from "@tanstack/react-router"
import { render, screen } from "@testing-library/react"
import { Component, type ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
  installModuleLoadGuard,
  isModuleLoadError,
} from "@/shared/lib/module-load-error"

// Sem rede, a falha ao baixar o código de uma tela não recarrega a página, e o
// código é pedido de novo quando a rede volta (API-12, DB-WEB-15).

const scriptUrl = "http://localhost/assets/usuarios-BFiPcGMg.js"
const cssUrl = "http://localhost/assets/usuarios-tabela.css"
const moduleError = () =>
  new TypeError(`Failed to fetch dynamically imported module: ${scriptUrl}`)
const reloadKey = (error: Error) => `tanstack_router_reload:${error.message}`

function preloadError(payload: unknown) {
  const event = new Event("vite:preloadError", { cancelable: true })
  Object.assign(event, { payload })
  window.dispatchEvent(event)
}

class Boundary extends Component<{ children: ReactNode }, { error: unknown }> {
  state = { error: undefined as unknown }
  static getDerivedStateFromError(error: unknown) {
    return { error }
  }
  render() {
    return this.state.error ? <p>falhou</p> : this.props.children
  }
}

let removeGuard: () => void = () => {}

beforeEach(() => {
  sessionStorage.clear()
  document.head.innerHTML = ""
  removeGuard = installModuleLoadGuard()
})

afterEach(() => {
  removeGuard()
  onlineManager.setOnline(true)
})

describe("isModuleLoadError", () => {
  it.each([
    `Failed to fetch dynamically imported module: ${scriptUrl}`,
    `error loading dynamically imported module: ${scriptUrl}`,
    "Importing a module script failed.",
    `Unable to preload CSS for ${cssUrl}`,
  ])("reconhece %s", (message) => {
    expect(isModuleLoadError(new TypeError(message))).toBe(true)
  })

  it("recusa outros erros", () => {
    expect(isModuleLoadError(new TypeError("Failed to fetch"))).toBe(false)
    expect(isModuleLoadError("texto")).toBe(false)
  })
})

describe("installModuleLoadGuard", () => {
  it("sem rede, marca a falha para o roteador não recarregar a página", () => {
    onlineManager.setOnline(false)
    const error = moduleError()

    preloadError(error)

    expect(sessionStorage.getItem(reloadKey(error))).toBe("1")
  })

  it("com rede, não marca: a recarga depois de um deploy continua", () => {
    const error = moduleError()

    preloadError(error)

    expect(sessionStorage.getItem(reloadKey(error))).toBeNull()
  })

  it("quando a rede volta, apaga as marcas feitas sem rede", () => {
    onlineManager.setOnline(false)
    const error = moduleError()
    preloadError(error)

    onlineManager.setOnline(true)

    expect(sessionStorage.getItem(reloadKey(error))).toBeNull()
  })

  it("na carga seguinte com rede, apaga as marcas que uma página anterior deixou", () => {
    removeGuard()
    const error = moduleError()
    sessionStorage.setItem(reloadKey(error), "1")
    sessionStorage.setItem(
      "devkit-produto-web.moduleLoadMarks",
      JSON.stringify([reloadKey(error)])
    )
    const routerOwnKey =
      "tanstack_router_reload:Failed to fetch dynamically imported module: x"
    sessionStorage.setItem(routerOwnKey, "1")

    removeGuard = installModuleLoadGuard()

    expect(sessionStorage.getItem(reloadKey(error))).toBeNull()
    expect(
      sessionStorage.getItem("devkit-produto-web.moduleLoadMarks")
    ).toBeNull()
    // A marca que o roteador gravou com rede fica: ela evita a recarga em ciclo.
    expect(sessionStorage.getItem(routerOwnKey)).toBe("1")
  })

  it("quando a rede volta, pede de novo o CSS que falhou", () => {
    const link = document.createElement("link")
    link.rel = "stylesheet"
    link.href = cssUrl
    document.head.append(link)
    onlineManager.setOnline(false)
    preloadError(new Error(`Unable to preload CSS for ${cssUrl}`))

    onlineManager.setOnline(true)

    const links = document.head.querySelectorAll<HTMLLinkElement>(
      'link[rel="stylesheet"]'
    )
    expect(links).toHaveLength(1)
    expect(links[0]).not.toBe(link)
    expect(links[0]?.href).toBe(cssUrl)
  })

  it("com a marca, o componente da rota mostra a falha em vez de recarregar", async () => {
    onlineManager.setOnline(false)
    const error = moduleError()
    preloadError(error)
    const Screen = lazyRouteComponent(() => Promise.reject(error))
    await Screen.preload?.()

    render(
      <Boundary>
        <Screen />
      </Boundary>
    )

    expect(await screen.findByText("falhou")).toBeInTheDocument()
  })

  it("depois da falha, o componente da rota busca o código de novo", async () => {
    let attempts = 0
    const Screen = lazyRouteComponent(async () => {
      attempts += 1
      if (attempts === 1) throw moduleError()
      return { default: () => <p>Usuários</p> }
    })
    await Screen.preload?.()

    await Screen.preload?.()
    render(<Screen />)

    expect(await screen.findByText("Usuários")).toBeInTheDocument()
    expect(attempts).toBe(2)
  })
})
