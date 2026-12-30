import type { KcContextLike } from "keycloakify/login/lib/useUserProfileForm"
import { useUserProfileForm } from "keycloakify/login/lib/useUserProfileForm"
import { useEffect, useState } from "react"
import { AppFieldLabel } from "@/shared/components/form/app-field-label"
import { Field, FieldError } from "@/shared/components/ui/field"
import { Input } from "@/shared/components/ui/input"
import type { I18n } from "../login.i18n"

type LoginProfileFieldsProps = {
  kcContext: KcContextLike
  i18n: I18n
  onIsFormSubmittableChange: (isFormSubmittable: boolean) => void
}

/**
 * O escopo é valor único de tipo texto, que é o que o perfil padrão do Keycloak
 * produz. A matriz inteira de tipos de campo da biblioteca não é reproduzida:
 * qualquer outro `inputType` cai num campo de texto.
 */
function toSingleValue(valueOrValues: string | string[]): string {
  return typeof valueOrValues === "string" ? valueOrValues : valueOrValues[0]
}

export function LoginProfileFields({
  kcContext,
  i18n,
  onIsFormSubmittableChange,
}: LoginProfileFieldsProps) {
  const { formState, dispatchFormAction } = useUserProfileForm({
    kcContext,
    i18n,
    doMakeUserConfirmPassword: false,
  })
  const { advancedMsg } = i18n
  const [touched, setTouched] = useState<ReadonlySet<string>>(() => new Set())
  const touch = (name: string) =>
    setTouched((names) => (names.has(name) ? names : new Set(names).add(name)))

  useEffect(() => {
    onIsFormSubmittableChange(formState.isFormSubmittable)
  }, [formState.isFormSubmittable, onIsFormSubmittableChange])

  return (
    <>
      {formState.formFieldStates.map(
        ({ attribute, displayableErrors, valueOrValues }) => {
          const value = toSingleValue(valueOrValues)

          // Campo oculto vai no envio; campo desabilitado não vai. Trocar um
          // pelo outro muda o que o servidor recebe.
          if (attribute.annotations.inputType === "hidden") {
            return (
              <Input
                key={attribute.name}
                type="hidden"
                name={attribute.name}
                value={value}
              />
            )
          }

          // O Keycloak abre a página com "Preencha este campo." em todo campo
          // obrigatório vazio. O erro do servidor fica escondido enquanto o
          // campo está vazio e ninguém mexeu nele; sair do campo vazio mostra o
          // erro da própria página.
          const errors = displayableErrors.filter(
            (error) =>
              error.source.type !== "server" ||
              value !== "" ||
              touched.has(attribute.name)
          )
          const hasError = errors.length > 0
          const errorId = `input-error-${attribute.name}`

          return (
            <Field key={attribute.name} data-invalid={hasError}>
              <AppFieldLabel
                htmlFor={attribute.name}
                required={attribute.required}
              >
                {advancedMsg(attribute.displayName ?? "")}
              </AppFieldLabel>
              <Input
                id={attribute.name}
                name={attribute.name}
                type="text"
                value={value}
                required={attribute.required}
                disabled={attribute.readOnly}
                autoComplete={attribute.autocomplete}
                aria-invalid={hasError}
                aria-describedby={hasError ? errorId : undefined}
                onChange={(event) =>
                  dispatchFormAction({
                    action: "update",
                    name: attribute.name,
                    valueOrValues: event.target.value,
                  })
                }
                onBlur={() => {
                  touch(attribute.name)
                  dispatchFormAction({
                    action: "focus lost",
                    name: attribute.name,
                    fieldIndex: undefined,
                  })
                }}
              />
              {hasError && (
                <FieldError
                  id={errorId}
                  errors={errors.map((error) => ({
                    message: error.errorMessageStr,
                  }))}
                />
              )}
            </Field>
          )
        }
      )}
    </>
  )
}
