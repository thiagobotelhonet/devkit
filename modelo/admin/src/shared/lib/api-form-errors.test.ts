import { type AnyFormApi, FieldApi, FormApi } from "@tanstack/react-form"
import { HTTPError } from "ky"
import { describe, expect, it } from "vitest"
import { hasApiFieldErrors, markApiFieldErrors } from "./api-form-errors"

/* Uma recusa da API, com o corpo já lido, como o cliente entrega. */
function refusal(status: number, body: object) {
  const error = new HTTPError(
    new Response(null, { status }),
    new Request("http://localhost/api/v1/customers"),
    {} as never
  )
  error.data = body
  return error
}

const values = { name: "Ana", isActive: true }

/* Sem o onSubmitMeta, o tipo do FormApi avulso não encaixa no AnyFormApi; o useForm das telas encaixa. */
const newForm = () =>
  new FormApi({ defaultValues: values }) as unknown as AnyFormApi

describe("erros da API no formulário", () => {
  it("a mensagem vai para o campo que a causou", () => {
    const form = newForm()
    form.mount()
    const field = new FieldApi({ form, name: "name" })
    field.mount()
    const nameTaken = refusal(409, {
      code: "Customers.CustomerNameTaken",
      detail: "Já existe um cliente com este nome.",
      field: "name",
    })

    expect(hasApiFieldErrors(nameTaken, values)).toBe(true)
    expect(markApiFieldErrors(form, nameTaken)).toBe(true)
    expect(field.getMeta().errorMap.onServer).toEqual({
      message: "Já existe um cliente com este nome.",
    })
  })

  it("campo que o formulário não tem, ou falha sem campo, fica para o aviso geral", () => {
    const form = newForm()
    const otherField = refusal(400, { errors: { Phone: ["Informe."] } })

    for (const error of [otherField, new TypeError("Failed to fetch")]) {
      expect(hasApiFieldErrors(error, values)).toBe(false)
      expect(markApiFieldErrors(form, error)).toBe(false)
    }
  })
})
