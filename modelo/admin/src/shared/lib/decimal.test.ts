import { expect, it } from "vitest"
import { formatDecimal, parseDecimal } from "./decimal"

it.each([
  ["1.234,56", 1234.56],
  ["1234,5", 1234.5],
  ["1234.56", 1234.56],
  ["R$ 10", 10],
  ["R$ 1.234.567,89", 1234567.89],
  /* Três casas depois do ponto é milhar, como em português. */
  ["1.234", 1234],
  ["10,", 10],
  [",5", 0.5],
  ["-3,20", -3.2],
  ["0", 0],
])("lê %s", (text, value) => {
  expect(parseDecimal(text)).toBe(value)
})

it("vazio é nulo, e o que não é número é indefinido", () => {
  for (const text of ["", "   ", "R$"]) expect(parseDecimal(text)).toBeNull()
  for (const text of ["dez", "1,2,3", "1.23.4", "12.34,5", "1,234.56", "-"])
    expect(parseDecimal(text), text).toBeUndefined()
})

it("com limite de casas, a casa a mais é recusada, não arredondada", () => {
  expect(parseDecimal("10,25", 2)).toBe(10.25)
  expect(parseDecimal("10,255", 2)).toBeUndefined()
})

it("escreve com milhar e as casas pedidas", () => {
  expect(formatDecimal(1234.5)).toBe("1.234,50")
  expect(formatDecimal(1234.5, 0)).toBe("1.235")
  expect(formatDecimal(0)).toBe("0,00")
})
