import { expect, it } from "vitest"
import { formatDateTime } from "@/shared/lib/format"

it("data com hora sai no fuso do sistema, sem vírgula no meio", () => {
  expect(formatDateTime("2027-01-05T13:00:00Z")).toBe("05/01/2027 10:00")
})

it("data com hora que não dá para ler vira um traço", () => {
  expect(formatDateTime("ontem")).toBe("—")
})
