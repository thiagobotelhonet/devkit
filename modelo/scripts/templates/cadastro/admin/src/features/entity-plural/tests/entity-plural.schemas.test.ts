import { describe, expectTypeOf, it } from "vitest"
import type { z } from "zod"
import type { ApiContract, ApiPagedContract } from "@/shared/api/api-contract"
import type {
  EntityNameInput,
  entityNameSchema,
  entityPluralPageSchema,
} from "../types/entity-plural.schemas"

describe("contrato da API de {{plural}}", () => {
  it("a lista é a que a API devolve", () => {
    expectTypeOf<
      ApiPagedContract<"PagedResultOfEntityNameResponse">
    >().toExtend<z.input<typeof entityPluralPageSchema>>()
  })

  it("{{o}} {{singular}} é {{o}} que a API devolve", () => {
    expectTypeOf<ApiContract["EntityNameResponse"]>().toExtend<
      z.input<typeof entityNameSchema>
    >()
  })

  it("o que o formulário envia é o que a API espera", () => {
    expectTypeOf<EntityNameInput>().toExtend<
      ApiContract["CreateEntityNameRequest"]
    >()
    expectTypeOf<EntityNameInput & { version: number }>().toExtend<
      Omit<ApiContract["UpdateEntityNameRequest"], "id">
    >()
  })
})
