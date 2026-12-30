import { expect, it } from "vitest"
import { z } from "zod"

it("a mensagem que o esquema não escreve sai em português", () => {
  const result = z.object({ nome: z.string() }).safeParse({ nome: 1 })

  expect(result.error?.issues[0].message).toBe(
    "Entrada inválida: esperava um texto, recebeu um número"
  )
})
