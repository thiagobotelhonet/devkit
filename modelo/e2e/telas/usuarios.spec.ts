import { expect, test } from "@playwright/test"
import { criarConta, vincular } from "../apoio/contas.ts"
import { entrar, semSessao } from "../apoio/login.ts"

test("RN-UP-42 · a administradora vincula uma conta pela tela, e ela passa a entrar", async ({ page, browser }) => {
  const carla = await criarConta("Carla Dias", { perfis: ["Administrator"] })
  await page.goto("/usuarios")
  await page.getByRole("button", { name: "Vincular usuário" }).click()
  const janela = page.getByRole("dialog", { name: "Vincular usuário" })
  await janela.getByLabel("ID no Keycloak").fill(carla.id)
  await janela.getByLabel("Nome").fill(carla.nome)
  await janela.getByLabel("E-mail").fill(carla.email)
  await janela.getByRole("button", { name: "Vincular" }).click()
  await expect(page.getByText("Usuário vinculado.")).toBeVisible()
  await expect(janela).toBeHidden()

  const dela = await semSessao(browser)
  await entrar(dela, carla.email, carla.senha)
  await expect(dela.getByRole("heading", { level: 1, name: "Usuários" })).toBeVisible()
})

test("RN-AUT-24 · quem é desativado perde o acesso mesmo com a sessão aberta", async ({ page, browser }) => {
  const davi = await criarConta("Davi Reis", { perfis: ["Administrator"] })
  await vincular(davi)
  const dele = await semSessao(browser)
  await entrar(dele, davi.email, davi.senha)
  await expect(dele.getByRole("heading", { level: 1, name: "Usuários" })).toBeVisible()

  // Conta nova entra no fim da lista, e página além da última abre a última (RN-UP-40, RN-UP-41).
  await page.goto("/usuarios?pagina=9999")
  const linha = page.getByRole("row").filter({ hasText: davi.email })
  await linha.getByRole("button", { name: /Desativar/ }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Desativar" }).click()
  await expect(page.getByText("Usuário desativado.")).toBeVisible()

  await dele.reload()
  await expect(dele.getByRole("heading", { level: 1, name: "Usuários" })).toHaveCount(0)
  await expect(dele.getByRole("button", { name: "Sair" })).toBeVisible()
})

test("RN-UP-39 · a lista de usuários cabe no celular, sem a página rolar para o lado @celular", async ({ page }) => {
  await page.goto("/usuarios")
  await expect(page.getByRole("heading", { level: 1, name: "Usuários" })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test("RN-UP-05 · na própria linha, Desativar mostra o motivo no clique e no toque @celular", async ({ page, isMobile }) => {
  await page.goto("/usuarios")
  const acao = page.getByRole("button", { name: /^Desativar: .*Peça a outro administrador/ })
  await expect(acao).toHaveAttribute("aria-disabled", "true")
  await acao.scrollIntoViewIfNeeded()
  const area = (await acao.boundingBox())!
  const [x, y] = [area.x + area.width / 2, area.y + area.height / 2]
  // Pelas coordenadas, como o dedo e o mouse: o Playwright não clica pelo elemento quando ele está desligado.
  if (isMobile) await page.touchscreen.tap(x, y)
  else await page.mouse.click(x, y)

  const motivo = page.locator("[data-slot=tooltip-content]").getByText("Peça a outro administrador para desativar a sua conta")
  await expect(motivo).toBeVisible()
  // Dá tempo de ler: o motivo não pode piscar e sumir.
  await page.waitForTimeout(1_000)
  await expect(motivo).toBeVisible()
  await expect(page.getByRole("alertdialog")).toHaveCount(0)
})
