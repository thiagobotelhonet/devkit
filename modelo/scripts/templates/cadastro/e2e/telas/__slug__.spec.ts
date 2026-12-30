import { expect, test } from "@playwright/test"

test("cadastra, acha, edita e exclui {{um}} {{singular}} @celular", async ({ page }) => {
  const nome = `Teste ${crypto.randomUUID().slice(0, 8)}`
  await page.goto("/{{slug}}")
  await page.getByRole("link", { name: "Nov{{o}} {{singular}}" }).click()
  await page.getByRole("textbox", { name: "Nome", exact: true }).fill(nome)
  await page.getByRole("button", { name: "Salvar" }).click()
  await expect(page.getByText("{{Singular}} criad{{o}}.")).toBeVisible()
  await expect(page.getByRole("heading", { level: 1, name: "{{Singular}}", exact: true })).toBeVisible()

  await page.goto("/{{slug}}")
  await page.getByRole("searchbox", { name: "Buscar por nome" }).fill(nome.toUpperCase())
  await page.getByRole("link", { name: `Editar: ${nome}` }).click()
  await page.getByRole("textbox", { name: "Nome", exact: true }).fill(`${nome} B`)
  await page.getByRole("button", { name: "Salvar" }).click()
  await expect(page.getByText("{{Singular}} salv{{o}}.")).toBeVisible()
  await expect(page.getByText(`${nome} B`)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  await page.getByRole("button", { name: "Excluir" }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Excluir" }).click()
  await expect(page.getByText("{{Singular}} excluíd{{o}}.")).toBeVisible()
  await expect(page.getByRole("heading", { level: 1, name: "{{Plural}}" })).toBeVisible()
})
