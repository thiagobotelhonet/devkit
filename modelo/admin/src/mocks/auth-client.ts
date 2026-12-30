import {
  type AuthClient,
  SignOutConnectionError,
} from "@/features/auth/api/auth.navigation"

/* Marcadores fixos; o scripts/check-build.mjs falha se eles chegarem ao dist/. */
const sessionKey = "devkit-produto-web.mock-bff-session"
const providerSessionKey = "devkit-produto-web.mock-keycloak-session"

/* A conta da simulação: o administrador da plataforma, ou uma conta sem acesso (RN-AUT-01). */
export type MockProfile = "administrator" | "user" | "no-role"

/* Só a simulação usa sessionStorage: faz o papel do cookie do BFF e da sessão do próprio Keycloak. */
function readStorage(key: string) {
  try {
    return sessionStorage.getItem(key)
  } catch {
    return null
  }
}
function writeStorage(key: string, value: string | null) {
  try {
    if (value === null) sessionStorage.removeItem(key)
    else sessionStorage.setItem(key, value)
  } catch {
    /* Sem armazenamento, a simulação esquece a sessão. */
  }
}

/* Como o cliente do BFF, só termina se a página voltar do cache. */
function leaveFor(url: string) {
  return new Promise<void>((resolve) => {
    window.addEventListener("pageshow", () => resolve(), { once: true })
    window.location.assign(url)
  })
}

/*
 * Faz o papel da página de entrada do Keycloak, que na simulação não existe: troca o documento inteiro, como o
 * navegador faz ao sair para o Keycloak, e "Continuar" entra com a conta simulada.
 */
function showMockEntry(returnTo: string) {
  document.open()
  document.close()
  document.title = "Entrar no Devkit Produto (simulação)"
  const heading = document.createElement("h1")
  heading.textContent = "Entrar no Devkit Produto (simulação)"
  const text = document.createElement("p")
  text.textContent =
    "Sem Keycloak: Continuar entra como o administrador simulado."
  const button = document.createElement("button")
  button.type = "button"
  button.textContent = "Continuar"
  button.addEventListener("click", () => {
    signInMockUser(mockProfile())
    window.location.assign(returnTo)
  })
  document.body.append(heading, text, button)
  return new Promise<void>(() => {})
}

export function hasMockSession() {
  return readStorage(sessionKey) !== null
}

/* O perfil fica na sessão do provedor: a conta é a mesma quando a do BFF acaba e a pessoa entra de novo sem senha. */
export function mockProfile(): MockProfile {
  const value = readStorage(providerSessionKey)
  return value === "user" || value === "no-role" ? value : "administrator"
}

export function signInMockUser(profile: MockProfile = "administrator") {
  writeStorage(providerSessionKey, profile)
  writeStorage(sessionKey, "active")
}

/* O BFF descartou a sessão (vencida ou revogada); o provedor mantém a dele. */
export function endMockSession() {
  writeStorage(sessionKey, null)
}

export function resetMockAuth() {
  writeStorage(sessionKey, null)
  writeStorage(providerSessionKey, null)
}

/* Faz o papel de /auth/login e /auth/logout sem servidor: não há Keycloak na simulação. */
export const mockAuthClient: AuthClient = {
  async signIn({ returnTo, prompt }) {
    if (prompt !== "login" && readStorage(providerSessionKey) !== null) {
      writeStorage(sessionKey, "active")
      return leaveFor(returnTo)
    }
    return showMockEntry(returnTo)
  },
  async signOut() {
    /* Como o BFF sem conexão: a saída não acontece (RN-AUT-28). */
    if (!navigator.onLine) throw new SignOutConnectionError()
    resetMockAuth()
  },
}
