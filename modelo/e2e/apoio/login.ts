import type { Browser, Page } from "@playwright/test"
import { enderecos } from "./ambiente.ts"

/** Uma janela de quem nunca entrou, em inglês: as páginas têm de aparecer em português mesmo assim (RN-AUT-03). */
export async function semSessao(browser: Browser) {
  const contexto = await browser.newContext({ baseURL: enderecos.front, storageState: { cookies: [], origins: [] }, locale: "en-US" })
  return contexto.newPage()
}

export async function digitarEmail(page: Page, email: string) {
  await page.getByLabel("E-mail").fill(email)
  await page.getByRole("button", { name: "Continuar" }).click()
}

export async function digitarSenha(page: Page, senha: string) {
  await page.locator("input[name=password]").fill(senha)
  await page.getByRole("button", { name: "Entrar" }).click()
}

/** Abre o sistema sem sessão, entra e espera voltar à página pedida. */
export async function entrar(page: Page, email: string, senha: string, pagina = "/usuarios") {
  await page.goto(pagina)
  await digitarEmail(page, email)
  await digitarSenha(page, senha)
  await page.waitForURL((url) => url.origin === enderecos.front && !/^\/(login|auth)\b/.test(url.pathname), { timeout: 30_000 })
}
