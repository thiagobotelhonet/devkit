import { resolve } from "node:path"
import { defineConfig, devices } from "@playwright/test"
import { enderecos } from "./apoio/ambiente.ts"

// Testes de tela contra o ambiente local (node scripts/ambiente.mjs subir). O relatório e as imagens das falhas ficam em
// artifacts/e2e/, fora do git.
const saida = resolve(import.meta.dirname, "..", "artifacts", "e2e")

export default defineConfig({
  testDir: "./telas",
  outputDir: resolve(saida, "falhas"),
  globalSetup: "./apoio/entrar-uma-vez.ts",
  fullyParallel: true,
  workers: 4,
  retries: 0,
  forbidOnly: !!process.env.CI,
  // O front local compila cada página na primeira visita: as esperas são maiores que o padrão do Playwright.
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { outputFolder: resolve(saida, "relatorio"), open: "never" }]],
  use: {
    baseURL: enderecos.front,
    storageState: resolve(import.meta.dirname, ".auth", "administradora.json"),
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "computador", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 768 } } },
    // Só o que muda de forma no celular: marque o teste com a etiqueta @celular.
    { name: "celular", grep: /@celular/, use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } } },
  ],
})
