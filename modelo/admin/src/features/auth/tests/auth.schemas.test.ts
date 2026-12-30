import { describe, expectTypeOf, it } from "vitest"
import type { z } from "zod"
import type { ApiContract } from "@/shared/api/api-contract"
import type { userSchema } from "../types/auth.schemas"

describe("contrato da API do usuário atual", () => {
  it("o /me é o que a API devolve", () => {
    expectTypeOf<ApiContract["GetCurrentUserResponse"]>().toExtend<
      z.input<typeof userSchema>
    >()
  })
})
