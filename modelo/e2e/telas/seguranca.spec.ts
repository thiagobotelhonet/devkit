import { expect, test } from "@playwright/test"
import { criarConta, vincular } from "../apoio/contas.ts"
import { entrar, semSessao } from "../apoio/login.ts"

// Só o painel compilado manda os cabeçalhos (node scripts/ambiente.mjs subir --compilado): no de desenvolvimento, o Vite
// põe script próprio na página.
test("A02 · o navegador não bloqueia nada do próprio painel, do login à saída", async ({ browser, request }) => {
  const inicio = await request.get("/")
  test.skip(!inicio.headers()["content-security-policy"], "painel de desenvolvimento, sem os cabeçalhos")

  const rita = await criarConta("Rita Souza", { perfis: ["Administrator"] })
  await vincular(rita)
  const page = await semSessao(browser)
  const bloqueios: string[] = []
  page.on("console", (mensagem) => {
    if (/content security policy/i.test(mensagem.text())) bloqueios.push(mensagem.text())
  })

  await entrar(page, rita.email, rita.senha, "/usuarios")
  await expect(page.getByRole("heading", { level: 1, name: "Usuários" })).toBeVisible()
  await page.reload()
  await expect(page.getByRole("heading", { level: 1, name: "Usuários" })).toBeVisible()
  await page.getByRole("button", { name: new RegExp(rita.email) }).filter({ visible: true }).click()
  await page.getByRole("menuitem", { name: "Sair" }).click()
  await expect(page.getByLabel("E-mail")).toBeVisible()
  expect(bloqueios).toEqual([])
})

test("A05 · script que alguém conseguisse pôr na página não roda", async ({ page, request }) => {
  const inicio = await request.get("/")
  test.skip(!inicio.headers()["content-security-policy"], "painel de desenvolvimento, sem os cabeçalhos")

  await page.goto("/usuarios")
  await expect(page.getByRole("heading", { level: 1, name: "Usuários" })).toBeVisible()
  const rodou = await page.evaluate(() => {
    const intruso = document.createElement("script")
    intruso.textContent = "window.intruso = true"
    document.body.append(intruso)
    return "intruso" in window
  })
  expect(rodou).toBe(false)
})
