import { ArrowLeftIcon } from "lucide-react"
import { type FormEvent, useState } from "react"
import { AppButton } from "@/shared/components/app-button"
import { AppFieldLabel } from "@/shared/components/form/app-field-label"
import { Field, FieldError, FieldGroup } from "@/shared/components/ui/field"
import { Input } from "@/shared/components/ui/input"
import { Spinner } from "@/shared/components/ui/spinner"
import { LoginLayout } from "../components/login-layout"
import { checkResetEmail } from "../email"
import type { KcContext } from "../KcContext"
import type { I18n } from "../login.i18n"
import { loginErrorMessage, toPlainText } from "../login.utils"
import { useSubmitting } from "../use-submit-state"

const emailErrorId = "input-error-username"

type LoginResetPasswordPageProps = {
  kcContext: Extract<KcContext, { pageId: "login-reset-password.ftl" }>
  i18n: I18n
}

/**
 * "Esqueceu a senha?" (RN-AUT-12). O Keycloak confere o campo vazio antes de
 * tirar os espaços e aceitaria o pedido só com espaços, então a página confere
 * antes do envio e manda o e-mail sem os espaços das pontas. A confirmação do
 * pedido volta na página de entrada (RN-AUT-13).
 */
export function LoginResetPasswordPage({
  kcContext,
  i18n,
}: LoginResetPasswordPageProps) {
  const { url, auth, messagesPerField } = kcContext
  const { msg, msgStr } = i18n
  const [typedEmail, setTypedEmail] = useState(auth.attemptedUsername ?? "")
  const [isEmailChecked, setIsEmailChecked] = useState(false)
  const [isSubmitting, setIsSubmitting] = useSubmitting()

  const checked = checkResetEmail(typedEmail)
  // Depois do primeiro envio, o e-mail é conferido a cada mudança (FRM-11).
  const hasLocalError = isEmailChecked && !checked.ok
  const hasServerError = messagesPerField.existsError("username")
  const emailError = hasLocalError
    ? msgStr("missingUsernameMessage")
    : hasServerError
      ? loginErrorMessage(toPlainText(messagesPerField.get("username")), msgStr)
      : undefined
  const hasEmailError = emailError !== undefined

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    setIsEmailChecked(true)
    if (!checked.ok) {
      event.preventDefault()
      return
    }
    setIsSubmitting(true)
  }

  return (
    <LoginLayout
      kcContext={kcContext}
      i18n={i18n}
      title={msg("resetPasswordHeading")}
      description={msg("resetPasswordDescription")}
      showMessage={!hasServerError}
    >
      <form
        id="kc-reset-password-form"
        action={url.loginAction}
        method="post"
        noValidate
        onSubmit={handleSubmit}
      >
        <FieldGroup className="gap-5">
          <Field data-invalid={hasEmailError}>
            <AppFieldLabel htmlFor="email" required>
              {msg("loginEmail")}
            </AppFieldLabel>
            {/* Sem name: quem vai ao Keycloak é o `username` escondido, já sem
                os espaços das pontas. */}
            <Input
              id="email"
              type="text"
              inputMode="email"
              value={typedEmail}
              onChange={(event) => setTypedEmail(event.target.value)}
              placeholder={msgStr("loginEmailPlaceholder")}
              autoFocus
              autoComplete="username"
              required
              aria-invalid={hasEmailError}
              aria-describedby={hasEmailError ? emailErrorId : undefined}
            />
            {hasEmailError && (
              <FieldError id={emailErrorId}>{emailError}</FieldError>
            )}
          </Field>
          <Input type="hidden" name="username" value={typedEmail.trim()} />

          <AppButton
            type="submit"
            variant="brand"
            size="lg"
            disabled={isSubmitting}
            className="w-full"
          >
            {isSubmitting && <Spinner aria-hidden />}
            {isSubmitting
              ? msg("resetPasswordSubmitting")
              : msg("resetPasswordSubmit")}
          </AppButton>
        </FieldGroup>
      </form>

      <AppButton
        variant="link"
        nativeButton={false}
        render={<a href={url.loginUrl} />}
        className="self-start px-0"
      >
        <ArrowLeftIcon />
        {msg("backToLogin")}
      </AppButton>
    </LoginLayout>
  )
}
