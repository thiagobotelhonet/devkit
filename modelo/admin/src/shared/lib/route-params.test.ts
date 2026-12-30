import { expect, it } from "vitest"
import { guidParam } from "./route-params"

it("o GUID fica em minúsculas, e o resto vira vazio", () => {
  expect(guidParam("5F0C3A52-8D9E-4B7A-9C61-2F4E8A1B7D30")).toBe(
    "5f0c3a52-8d9e-4b7a-9c61-2f4e8a1b7d30"
  )
  for (const value of ["", "42", "novo", "5f0c3a52-8d9e-4b7a-9c61"])
    expect(guidParam(value), value).toBe("")
})
