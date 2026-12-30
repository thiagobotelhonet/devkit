import { HTTPError } from "ky"
import { z } from "zod"

/* A API recusou a gravação porque a conta de quem age deixou de valer enquanto ela esperava. */
export const resourceDeniedCode = "Authorization.ResourceDenied"

export type ApiProblem = {
  status: number
  /* Motivo estável: decida por ele, nunca pelos textos. */
  code?: string
  title?: string
  detail?: string
  fieldErrors: Record<string, string[]>
  traceId?: string
}

const optionalText = z
  .string()
  .nullish()
  .catch(undefined)
  .transform((text) => text ?? undefined)

const problemBodySchema = z.object({
  code: optionalText,
  title: optionalText,
  detail: optionalText,
  /* O campo que causou a recusa de uma regra, como o nome repetido. A mensagem dele é o `detail`. */
  field: optionalText,
  traceId: optionalText,
  errors: z.record(z.string(), z.array(z.string())).nullish().catch(undefined),
})

export function readApiProblem(error: unknown): ApiProblem | undefined {
  if (!(error instanceof HTTPError)) return undefined

  const parsed = problemBodySchema.safeParse(error.data)
  const body: Partial<z.output<typeof problemBodySchema>> = parsed.success
    ? parsed.data
    : {}

  return withoutEmptyFields({
    status: error.response.status,
    code: body.code,
    title: body.title,
    detail: body.detail,
    fieldErrors: formFieldErrors({
      ...(body.field && body.detail ? { [body.field]: [body.detail] } : {}),
      ...body.errors,
    }),
    traceId: body.traceId,
  })
}

/* A API nomeia campos como propriedades C# (Address.ZipCode); o formulário, como JSON (address.zipCode). */
function formFieldErrors(errors: Record<string, string[]>) {
  return Object.fromEntries(
    Object.entries(errors).map(([field, messages]) => [
      field
        .split(".")
        .map((part) => part.charAt(0).toLowerCase() + part.slice(1))
        .join("."),
      messages,
    ])
  )
}

function withoutEmptyFields(problem: ApiProblem): ApiProblem {
  return Object.fromEntries(
    Object.entries(problem).filter(([, value]) => value !== undefined)
  ) as ApiProblem
}
