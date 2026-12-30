import { mkdirSync, rmSync } from "node:fs"
import { resolve } from "node:path"
import { chromium } from "@playwright/test"
import { doEnv, enderecos } from "./ambiente.ts"
import { entrar } from "./login.ts"

// Entra uma vez com a conta de desenvolvimento, que é administradora, e guarda a sessão para os testes.
export default async function entrarUmaVez() {
  const pasta = resolve(import.meta.dirname, "..", ".auth")
  rmSync(pasta, { recursive: true, force: true })
  mkdirSync(pasta, { recursive: true, mode: 0o700 })
  if (!(await fetch(`${enderecos.front}/login`).catch(() => null))?.ok)
    throw new Error(`O sistema não respondeu em ${enderecos.front}: rode node scripts/ambiente.mjs subir.`)
  const navegador = await chromium.launch()
  try {
    const page = await navegador.newPage({ baseURL: enderecos.front })
    await entrar(page, "developer@example.test", doEnv("DEV_ADMIN_PASSWORD"))
    await page.context().storageState({ path: resolve(pasta, "administradora.json") })
  } finally {
    await navegador.close()
  }
}
