import { expect, it } from "vitest"
import { roleLabel } from "../types/auth.schemas"

it("traduz os papéis conhecidos do /me", () => {
  expect(roleLabel(["Administrator"])).toBe("Administrador")
  expect(roleLabel(["User"])).toBe("Usuário")
  expect(roleLabel(["Administrator", "User"])).toBe("Administrador, Usuário")
})

it("ignora papel desconhecido e devolve vazio sem papel conhecido", () => {
  expect(roleLabel(["Auditor", "User"])).toBe("Usuário")
  expect(roleLabel(["Auditor"])).toBeUndefined()
  expect(roleLabel([])).toBeUndefined()
})
