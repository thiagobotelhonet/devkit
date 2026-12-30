import "@testing-library/jest-dom/vitest"
import { configure } from "@testing-library/react"
import { toast } from "sonner"
import { afterEach } from "vitest"
import { setAuthClient } from "@/features/auth/api/auth.navigation"
import { mockAuthClient } from "@/mocks/auth-client"
import { Route as RootRoute } from "@/routes/__root"
import { configureZod } from "@/shared/lib/zod"

configure({ asyncUtilTimeout: 3000 })

// O sonner guarda os toasts num estado do módulo, que sobrevive à limpeza da
// Testing Library: o Toaster montado no teste seguinte reexibe o que ainda
// estava ativo, e a busca pelo texto acha dois avisos (TST-04).
afterEach(() => {
  toast.dismiss()
  // A ida ao login simulada não termina: trocar o cliente esquece a do teste anterior.
  setAuthClient(mockAuthClient)
})

setAuthClient(mockAuthClient)
configureZod()

window.scrollTo = () => {}

window.matchMedia = (query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addEventListener: () => {},
  removeEventListener: () => {},
  addListener: () => {},
  removeListener: () => {},
  dispatchEvent: () => false,
})

// A casca do documento (<html>, <head>, <body>) é da página no navegador; no
// teste, o app renderiza dentro do contêiner da Testing Library. O React 19
// levaria o <body> da casca para o documento do jsdom e brigaria com o contêiner.
delete (RootRoute.options as { shellComponent?: unknown }).shellComponent
