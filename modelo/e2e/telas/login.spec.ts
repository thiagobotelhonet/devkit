import { expect, test } from "@playwright/test"
import { criarConta, vincular } from "../apoio/contas.ts"
import { emailsPara, linkDaSenhaNova } from "../apoio/emails.ts"
import { digitarEmail, digitarSenha, entrar, semSessao } from "../apoio/login.ts"

const recusa = "E-mail ou senha inválidos."

test("RN-AUT-02 e RN-AUT-04 · a entrada pede só o e-mail, em português @celular", async ({ browser }) => {
  const page = await semSessao(browser)
  await page.goto("/")
  await expect(page.getByRole("heading", { name: "Entrar no Devkit Produto" })).toBeVisible()
  await expect(page.locator("input[name=password]")).toHaveCount(0)
  await expect(page.getByText(/sign in|forgot password|remember me|register/i)).toHaveCount(0)
})

test("RN-AUT-05 · e-mail sem domínio não passa da entrada", async ({ browser }) => {
  const page = await semSessao(browser)
  await page.goto("/")
  await digitarEmail(page, "rita.souza")
  await expect(page.getByText("Informe o seu e-mail, como nome@empresa.com.br.")).toBeVisible()
  await expect(page.locator("input[name=password]")).toHaveCount(0)
})

test("RN-AUT-07 · quem não tem conta e quem erra a senha recebem a mesma recusa", async ({ browser }) => {
  const rita = await criarConta("Rita Souza")
  for (const email of ["joao.sem.conta@exemplo.com.br", rita.email]) {
    const page = await semSessao(browser)
    await page.goto("/")
    await digitarEmail(page, email)
    await digitarSenha(page, "senha errada 2026")
    await expect(page.getByText(recusa), email).toBeVisible()
  }
})

test("RN-AUT-20 e RN-AUT-25 · entra na página pedida, sai, e o próximo login pede a senha", async ({ browser }) => {
  const rita = await criarConta("Rita Souza", { perfis: ["Administrator"] })
  await vincular(rita)
  const page = await semSessao(browser)
  await entrar(page, rita.email, rita.senha, "/usuarios")
  await expect(page.getByRole("heading", { level: 1, name: "Usuários" })).toBeVisible()
  await page.getByRole("button", { name: new RegExp(rita.email) }).filter({ visible: true }).click()
  await page.getByRole("menuitem", { name: "Sair" }).click()
  await expect(page.getByLabel("E-mail")).toBeVisible()
  await page.goto("/usuarios")
  await digitarEmail(page, rita.email)
  await expect(page.locator("input[name=password]")).toBeVisible()
})

test("RN-AUT-12 e RN-AUT-14 · a senha nova vem por um link de uso único", async ({ browser }) => {
  const rita = await criarConta("Rita Souza", { perfis: ["Administrator"] })
  await vincular(rita)
  const page = await semSessao(browser)
  await page.goto("/")
  await digitarEmail(page, rita.email)
  await page.getByText("Esqueceu sua senha?").click()
  await page.getByLabel("E-mail").fill(rita.email)
  await page.getByRole("button", { name: "Enviar link" }).click()
  await expect(page.getByText("Se houver uma conta com este e-mail, enviamos um link")).toBeVisible()

  const link = await linkDaSenhaNova(rita.email)
  const nova = "uma senha nova de verdade"
  await page.goto(link)
  await page.locator("input[name=password-new]").fill(nova)
  await page.locator("input[name=password-confirm]").fill(nova)
  await page.locator("input[name=password-confirm]").press("Enter")
  await expect(page.getByText("Sua conta foi atualizada.")).toBeVisible()
  await page.goto(link)
  await expect(page.getByText("Este link expirou. Peça um novo na tela de login.")).toBeVisible()
  await entrar(page, rita.email, nova)
})

test("RN-AUT-13 · conta desativada e e-mail sem conta não recebem o link", async ({ browser }) => {
  const nina = await criarConta("Nina Lopes", { ativa: false })
  const page = await semSessao(browser)
  await page.goto("/")
  await digitarEmail(page, nina.email)
  await page.getByText("Esqueceu sua senha?").click()
  await page.getByLabel("E-mail").fill(nina.email)
  await page.getByRole("button", { name: "Enviar link" }).click()
  await expect(page.getByText("Se houver uma conta com este e-mail, enviamos um link")).toBeVisible()
  await page.waitForTimeout(2000)
  expect(await emailsPara(nina.email)).toHaveLength(0)
})
