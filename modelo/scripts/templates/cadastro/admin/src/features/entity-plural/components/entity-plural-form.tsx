import { revalidateLogic, useForm, useStore } from "@tanstack/react-form"
import { useRef } from "react"
import { toast } from "sonner"
import { readApiProblem } from "@/shared/api/api-problem"
import { ActionRequestError } from "@/shared/components/action-request-error"
import { AppSection } from "@/shared/components/app-section"
import { AppFieldLabel } from "@/shared/components/form/app-field-label"
import { AppFormLayout } from "@/shared/components/form/app-form-layout"
import {
  AppLeaveGuard,
  useFormHasChanges,
} from "@/shared/components/form/app-leave-guard"
import { AppSegmentedControl } from "@/shared/components/form/app-segmented-control"
import { RequestError } from "@/shared/components/request-error"
import { Button } from "@/shared/components/ui/button"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/shared/components/ui/field"
import { Input } from "@/shared/components/ui/input"
import { useIsMounted } from "@/shared/hooks/use-is-mounted"
import {
  hasApiFieldErrors,
  markApiFieldErrors,
} from "@/shared/lib/api-form-errors"
import {
  focusFirstInvalidField,
  focusInvalidFieldIn,
} from "@/shared/lib/form-focus"
import {
  type EntityName,
  type EntityNameInput,
  entityNameChangedCode,
  entityNameInputSchema,
} from "../types/entity-plural.schemas"

const emptyValues: EntityNameInput = { name: "", isActive: true }

/* Criar e editar são o mesmo formulário. Não conhece transporte (FRM-26): o onSave rejeita com o erro que volta como `error`. */
export function EntityPluralForm({
  item,
  error,
  onSave,
  onSaved,
  onCancel,
  onReload,
}: {
  /* {{O}} {{singular}} em edição; sem el{{e}}, é um cadastro novo. */
  item?: EntityName
  error: unknown
  onSave: (input: EntityNameInput) => Promise<EntityName>
  onSaved: (item: EntityName) => void
  onCancel: () => void
  /* Busca os dados atuais, quando outra pessoa gravou no meio. */
  onReload?: () => void
}) {
  const isMounted = useIsMounted()
  const formElement = useRef<HTMLFormElement>(null)
  const form = useForm({
    defaultValues: item
      ? { name: item.name, isActive: item.isActive }
      : emptyValues,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: entityNameInputSchema },
    listeners: {
      onChange: ({ fieldApi }) => fieldApi.setErrorMap({ onServer: undefined }),
    },
    onSubmitInvalid: focusFirstInvalidField,
    onSubmit: async ({ value, formApi }) => {
      if (item && formApi.state.isDefaultValue) {
        toast.info("Nada mudou: não há o que salvar.")
        return
      }
      try {
        const saved = await onSave(entityNameInputSchema.parse(value))
        /* Quem saiu com a gravação no meio não é puxado de volta. */
        if (isMounted()) onSaved(saved)
      } catch (saveError) {
        if (markApiFieldErrors(formApi, saveError))
          focusInvalidFieldIn(formElement.current)
      }
    },
  })
  const isSubmitting = useStore(form.store, (state) => state.isSubmitting)
  const hasChanges = useFormHasChanges(form)
  const wasChanged = readApiProblem(error)?.code === entityNameChangedCode

  return (
    <form
      ref={formElement}
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        /* O botão só desliga depois de uma renderização; um segundo Enter pode chegar antes. */
        if (form.state.isSubmitting) return
        void form.handleSubmit()
      }}
    >
      <AppFormLayout>
        <AppSection title="Dados d{{o}} {{singular}}">
          <FieldGroup>
            <form.Field name="name">
              {(field) => {
                const isInvalid =
                  field.state.meta.isTouched && !field.state.meta.isValid
                return (
                  <Field data-invalid={isInvalid || undefined}>
                    <AppFieldLabel htmlFor="entity-name-name" required>
                      Nome
                    </AppFieldLabel>
                    <Input
                      id="entity-name-name"
                      name={field.name}
                      required
                      autoComplete="off"
                      autoFocus={!item}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) =>
                        field.handleChange(event.target.value)
                      }
                      readOnly={isSubmitting}
                      aria-invalid={isInvalid || undefined}
                      aria-describedby={
                        isInvalid ? "entity-name-name-erro" : undefined
                      }
                    />
                    {isInvalid && (
                      <FieldError
                        id="entity-name-name-erro"
                        errors={field.state.meta.errors}
                      />
                    )}
                  </Field>
                )
              }}
            </form.Field>

            <form.Field name="isActive">
              {(field) => (
                <Field>
                  <FieldLabel id="entity-name-situacao">Situação</FieldLabel>
                  <AppSegmentedControl
                    id="entity-name-situacao-opcao"
                    aria-labelledby="entity-name-situacao"
                    disabled={isSubmitting}
                    value={field.state.value ? "active" : "inactive"}
                    options={[
                      { value: "active", label: "Ativ{{o}}" },
                      { value: "inactive", label: "Inativ{{o}}" },
                    ]}
                    onValueChange={(value) =>
                      field.handleChange(value === "active")
                    }
                  />
                </Field>
              )}
            </form.Field>
          </FieldGroup>
        </AppSection>

        {wasChanged ? (
          <RequestError
            kind="action"
            error={error}
            message="Outra pessoa alterou est{{e}} {{singular}} enquanto você editava, e nada foi gravado. Carregue os dados atuais para continuar: o que você digitou aqui se perde."
            onRetry={onReload}
            retryLabel="Carregar os dados atuais"
          />
        ) : (
          Boolean(error) &&
          !hasApiFieldErrors(error, form.state.values) && (
            <ActionRequestError error={error} />
          )
        )}

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={onCancel}
          >
            Cancelar
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            Salvar
          </Button>
        </div>
      </AppFormLayout>
      <AppLeaveGuard when={hasChanges && !isSubmitting} />
    </form>
  )
}
