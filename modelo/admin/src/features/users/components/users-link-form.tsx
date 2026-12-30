import {
  type AnyFormApi,
  revalidateLogic,
  useForm,
  useStore,
} from "@tanstack/react-form"
import { readApiProblem } from "@/shared/api/api-problem"
import { ActionRequestError } from "@/shared/components/action-request-error"
import { AppFieldLabel } from "@/shared/components/form/app-field-label"
import { Button } from "@/shared/components/ui/button"
import { DialogFooter } from "@/shared/components/ui/dialog"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
} from "@/shared/components/ui/field"
import { Input } from "@/shared/components/ui/input"
import { focusFirstInvalidField } from "@/shared/lib/form-focus"
import {
  type LinkUserInput,
  type LinkUserValues,
  linkUserInputSchema,
} from "../types/users.schemas"

const emptyValues: LinkUserValues = { subject: "", userName: "", userEmail: "" }

/* O readApiProblem já traduz os nomes PascalCase da API para os do formulário. */
function apiFieldMessages(error: unknown): Record<string, string> {
  const problem = readApiProblem(error)
  if (problem?.code === "Identity.AlreadyLinked" && problem.detail)
    return { subject: problem.detail }
  return Object.fromEntries(
    Object.entries(problem?.fieldErrors ?? {})
      .filter(([name]) => name in emptyValues)
      .map(([name, messages]) => [name, messages.join(" ")])
  )
}

/* Põe cada mensagem da API embaixo do campo dela, no formato { message } que o FieldError lê. */
function markApiFieldErrors(form: AnyFormApi, error: unknown) {
  const messages = Object.entries(apiFieldMessages(error))
  if (messages.length === 0) return
  form.setErrorMap({
    onServer: {
      fields: Object.fromEntries(
        messages.map(([name, message]) => [name, { message }])
      ),
    },
  })
}

const fields = [
  {
    name: "subject",
    label: "ID no Keycloak",
    type: "text",
    description:
      "No Keycloak, abra Users, escolha a pessoa e copie o ID da aba Details.",
  },
  { name: "userName", label: "Nome", type: "text" },
  { name: "userEmail", label: "E-mail", type: "email" },
] as const

/* Não conhece transporte (FRM-26): o onSave rejeita com o erro que volta como `error`. */
export function UsersLinkForm({
  error,
  onSave,
  onCancel,
}: {
  error: unknown
  onSave: (input: LinkUserInput) => Promise<unknown>
  onCancel: () => void
}) {
  const form = useForm({
    defaultValues: emptyValues,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: linkUserInputSchema },
    listeners: {
      onChange: ({ fieldApi }) => fieldApi.setErrorMap({ onServer: undefined }),
    },
    onSubmitInvalid: focusFirstInvalidField,
    onSubmit: async ({ value, formApi }) => {
      try {
        await onSave(linkUserInputSchema.parse(value))
      } catch (saveError) {
        markApiFieldErrors(formApi, saveError)
      }
    },
  })

  const isSubmitting = useStore(form.store, (state) => state.isSubmitting)
  const hasFormError =
    Boolean(error) && Object.keys(apiFieldMessages(error)).length === 0

  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        event.stopPropagation()
        /* O botão só desliga depois de uma renderização; um segundo Enter pode chegar antes. */
        if (form.state.isSubmitting) return
        void form.handleSubmit()
      }}
    >
      <FieldGroup className="gap-4">
        {fields.map((spec, index) => (
          <form.Field key={spec.name} name={spec.name}>
            {(field) => {
              const id = `vincular-usuario-${spec.name}`
              const descriptionId = `${id}-descricao`
              const errorId = `${id}-erro`
              const hasDescription = "description" in spec
              const isInvalid =
                field.state.meta.isTouched && !field.state.meta.isValid
              const describedBy = [
                hasDescription && descriptionId,
                isInvalid && errorId,
              ]
                .filter(Boolean)
                .join(" ")
              return (
                <Field data-invalid={isInvalid || undefined}>
                  <AppFieldLabel htmlFor={id} required>
                    {spec.label}
                  </AppFieldLabel>
                  <Input
                    id={id}
                    type={spec.type}
                    required
                    name={field.name}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    aria-invalid={isInvalid || undefined}
                    aria-describedby={describedBy || undefined}
                    readOnly={isSubmitting}
                    autoComplete="off"
                    autoFocus={index === 0}
                  />
                  {hasDescription && (
                    <FieldDescription id={descriptionId}>
                      {spec.description}
                    </FieldDescription>
                  )}
                  {isInvalid && (
                    <FieldError id={errorId} errors={field.state.meta.errors} />
                  )}
                </Field>
              )
            }}
          </form.Field>
        ))}
      </FieldGroup>

      {hasFormError && <ActionRequestError error={error} />}

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          disabled={isSubmitting}
          onClick={onCancel}
        >
          Cancelar
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          Vincular
        </Button>
      </DialogFooter>
    </form>
  )
}
