import { describe, expectTypeOf, it } from "vitest"
import type { z } from "zod"
import type { ApiContract, ApiPagedContract } from "@/shared/api/api-contract"
import type {
  linkedUserSchema,
  linkUserInputSchema,
  UserAccessChange,
  userAccessSchema,
  usersPageSchema,
} from "../types/users.schemas"

describe("contrato da API de usuários", () => {
  it("a lista é a que a API devolve", () => {
    expectTypeOf<
      ApiPagedContract<"PagedResultOfListUsersItemResponse">
    >().toExtend<z.input<typeof usersPageSchema>>()
  })

  it("o vínculo gravado é o que a API devolve", () => {
    expectTypeOf<ApiContract["RegisterUserResponse"]>().toExtend<
      z.input<typeof linkedUserSchema>
    >()
  })

  it("o vínculo enviado é o que a API espera", () => {
    expectTypeOf<z.output<typeof linkUserInputSchema>>().toExtend<
      ApiContract["RegisterUserRequest"]
    >()
  })

  it("a mudança de acesso enviada é a que a API espera", () => {
    expectTypeOf<UserAccessChange>().toExtend<
      Omit<ApiContract["UpdateUserAccessRequest"], "userId">
    >()
  })

  it("o acesso gravado é o que a API devolve", () => {
    expectTypeOf<ApiContract["UpdateUserAccessResponse"]>().toExtend<
      z.input<typeof userAccessSchema>
    >()
  })
})
