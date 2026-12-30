import type { AnyFormApi } from "@tanstack/react-form"
import { readApiProblem } from "@/shared/api/api-problem"

/* Só as mensagens de campos que o formulário tem. As outras ficam para o aviso geral. */
function apiFieldMessages(error: unknown, values: object) {
  return Object.entries(readApiProblem(error)?.fieldErrors ?? {}).filter(
    ([name]) => name in values
  )
}

export function hasApiFieldErrors(error: unknown, values: object) {
  return apiFieldMessages(error, values).length > 0
}

/* Põe cada mensagem da API embaixo do campo dela, no formato { message } que o FieldError lê. Diz se achou algum. */
export function markApiFieldErrors(form: AnyFormApi, error: unknown) {
  const messages = apiFieldMessages(error, form.state.values)
  if (messages.length === 0) return false
  form.setErrorMap({
    onServer: {
      fields: Object.fromEntries(
        messages.map(([name, texts]) => [name, { message: texts.join(" ") }])
      ),
    },
  })
  return true
}
