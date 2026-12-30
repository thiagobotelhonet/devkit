import { expect, it } from "vitest"
import { appConfig } from "@/config/app"
import { documentTitle } from "@/shared/lib/page-title"

const match = (title?: string) => ({ staticData: { title } })

it("a aba do navegador diz a tela mais funda e o produto", () => {
  expect(documentTitle([match(), match("Pedidos"), match("Novo pedido")])).toBe(
    `Novo pedido · ${appConfig.name}`
  )
  expect(documentTitle([match(), match("Pedidos"), match()])).toBe(
    `Pedidos · ${appConfig.name}`
  )
})

it("sem título, fica só o produto", () => {
  expect(documentTitle([match()])).toBe(appConfig.name)
})
