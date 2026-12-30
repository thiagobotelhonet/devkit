import { useState } from "react"
import { AppButton } from "@/shared/components/app-button"
import { AppCheckboxField } from "@/shared/components/form/app-checkbox-field"
import { AppFieldLabel } from "@/shared/components/form/app-field-label"
import { Field, FieldError, FieldGroup } from "@/shared/components/ui/field"
import { Spinner } from "@/shared/components/ui/spinner"
import { LoginLayout } from "../components/login-layout"
import { LoginPasswordInput } from "../components/login-password-input"
import type { KcContext } from "../KcContext"
import type { I18n } from "../login.i18n"
import { toPlainText } from "../login.utils"
import { useSubmitState } from "../use-submit-state"

const newPasswordErrorId = "input-error-password"
const confirmationErrorId = "input-error-password-confirm"

type LoginUpdatePasswordPageProps = {
  kcContext: Extract<KcContext, { pageId: "login-update-password.ftl" }>
  i18n: I18n
}

/**
 * Criar a senha, a mesma página do link de senha nova e do primeiro acesso
 * (RN-AUT-11, RN-AUT-16). A recusa da política vem do Keycloak, com os textos
 * que o tema reescreve em `login.i18n.ts`.
 */
export function LoginUpdatePasswordPage({
  kcContext,
  i18n,
}: LoginUpdatePasswordPageProps) {
  const { url, message, messagesPerField, isAppInitiatedAction } = kcContext
  const { msg, msgStr } = i18n
  const { isSaving, isBusy, onSubmit, onCancelClick } = useSubmitState()
  // Já marcado (RN-AUT-27).
  const [logoutOtherSessions, setLogoutOtherSessions] = useState(true)

  const hasNewPasswordError = messagesPerField.existsError("password")
  const hasConfirmationError = messagesPerField.existsError("password-confirm")
  const hasAnyError = hasNewPasswordError || hasConfirmationError
  // O Keycloak abre a página com "Você precisa mudar sua senha.", e o título já
  // diz o que fazer. Outras mensagens continuam aparecendo.
  const isChangePasswordNotice =
    message !== undefined &&
    [msgStr("resetPasswordMessage"), msgStr("updatePasswordMessage")].includes(
      toPlainText(message.summary).trim()
    )

  return (
    <LoginLayout
      kcContext={kcContext}
      i18n={i18n}
      title={msg("updatePasswordHeading")}
      description={msg("updatePasswordDescription")}
      showMessage={!hasAnyError && !isChangePasswordNotice}
    >
      <form
        id="kc-passwd-update-form"
        action={url.loginAction}
        method="post"
        noValidate
        onSubmit={onSubmit}
      >
        <FieldGroup className="gap-5">
          <Field data-invalid={hasNewPasswordError}>
            <AppFieldLabel htmlFor="password-new" required>
              {msg("updatePasswordNew")}
            </AppFieldLabel>
            <LoginPasswordInput
              id="password-new"
              name="password-new"
              autoComplete="new-password"
              autoFocus
              required
              aria-invalid={hasNewPasswordError}
              aria-describedby={
                hasNewPasswordError ? newPasswordErrorId : undefined
              }
              i18n={i18n}
            />
            {hasNewPasswordError && (
              <FieldError id={newPasswordErrorId}>
                {toPlainText(messagesPerField.get("password"))}
              </FieldError>
            )}
          </Field>

          <Field data-invalid={hasConfirmationError}>
            <AppFieldLabel htmlFor="password-confirm" required>
              {msg("updatePasswordConfirm")}
            </AppFieldLabel>
            <LoginPasswordInput
              id="password-confirm"
              name="password-confirm"
              autoComplete="new-password"
              required
              aria-invalid={hasConfirmationError}
              aria-describedby={
                hasConfirmationError ? confirmationErrorId : undefined
              }
              i18n={i18n}
            />
            {hasConfirmationError && (
              <FieldError id={confirmationErrorId}>
                {toPlainText(messagesPerField.get("password-confirm"))}
              </FieldError>
            )}
          </Field>

          <AppCheckboxField
            id="logout-sessions"
            name="logout-sessions"
            label={msgStr("updatePasswordLogoutOthers")}
            checked={logoutOtherSessions}
            onCheckedChange={setLogoutOtherSessions}
          />

          <div className="flex flex-col gap-2">
            <AppButton
              type="submit"
              variant="brand"
              size="lg"
              disabled={isBusy}
              className="w-full"
            >
              {isSaving && <Spinner aria-hidden />}
              {isSaving
                ? msg("updatePasswordSubmitting")
                : msg("updatePasswordSubmit")}
            </AppButton>
            {isAppInitiatedAction && (
              <AppButton
                type="submit"
                variant="outline"
                size="lg"
                name="cancel-aia"
                aria-disabled={isBusy || undefined}
                onClick={onCancelClick}
                value="true"
                className="w-full aria-disabled:pointer-events-none aria-disabled:opacity-50"
              >
                {msg("doCancel")}
              </AppButton>
            )}
          </div>
        </FieldGroup>
      </form>
    </LoginLayout>
  )
}
