import { type FormEvent, useState } from "react"
import { AppButton } from "@/shared/components/app-button"
import { AppFieldLabel } from "@/shared/components/form/app-field-label"
import { Field, FieldError, FieldGroup } from "@/shared/components/ui/field"
import { Input } from "@/shared/components/ui/input"
import { Spinner } from "@/shared/components/ui/spinner"
import { LoginAttemptedUser } from "../components/login-attempted-user"
import { LoginLayout } from "../components/login-layout"
import { LoginPasswordInput } from "../components/login-password-input"
import { checkLoginEmail } from "../email"
import type { KcContext } from "../KcContext"
import type { I18n } from "../login.i18n"
import { backToAppUrl, loginErrorMessage, toPlainText } from "../login.utils"
import { useSubmitting } from "../use-submit-state"

const emailErrorId = "username-error"
const credentialsErrorId = "input-error"

type LoginPageProps = {
  kcContext: Extract<KcContext, { pageId: "login.ftl" }>
  i18n: I18n
}

/**
 * Página de entrada em duas etapas sobre o formulário único do Keycloak
 * (`username` e `password` para o `loginAction`). A etapa do e-mail não envia
 * nada: o Keycloak só é consultado com a senha (RN-AUT-04).
 */
export function LoginPage({ kcContext, i18n }: LoginPageProps) {
  const { realm, url, usernameHidden, login, auth, messagesPerField } =
    kcContext
  const { msg, msgStr } = i18n
  // Com o e-mail na página (senha errada, bloqueio, confirmação do pedido de
  // senha nova), o Keycloak já tem o usuário tentado: a página abre na senha, e
  // trocar de usuário reinicia o login nele.
  const emailFromKeycloak =
    (usernameHidden ? auth.attemptedUsername : login.username)?.trim() ||
    undefined
  const [email, setEmail] = useState(emailFromKeycloak)
  const [typedEmail, setTypedEmail] = useState("")
  const [isEmailChecked, setIsEmailChecked] = useState(false)
  const [isSubmitting, setIsSubmitting] = useSubmitting()

  const isPasswordStep = email !== undefined
  // Depois do primeiro "Continuar", o e-mail é conferido a cada mudança
  // (FRM-11).
  const hasEmailError = isEmailChecked && !checkLoginEmail(typedEmail).ok
  const hasCredentialsError =
    isPasswordStep && messagesPerField.existsError("username", "password")
  const credentialsError = hasCredentialsError
    ? loginErrorMessage(
        toPlainText(messagesPerField.getFirstError("username", "password")),
        msgStr
      )
    : undefined
  const appHref =
    credentialsError === undefined
      ? undefined
      : backToAppUrl(credentialsError, msgStr, kcContext)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (isPasswordStep) {
      setIsSubmitting(true)
      return
    }
    event.preventDefault()
    const checked = checkLoginEmail(typedEmail)
    setIsEmailChecked(true)
    if (checked.ok) {
      setEmail(checked.email)
    }
  }

  function switchUser() {
    setEmail(undefined)
    setTypedEmail("")
    setIsEmailChecked(false)
  }

  return (
    <LoginLayout
      kcContext={kcContext}
      i18n={i18n}
      title={msg("loginHeading")}
      showMessage={!hasCredentialsError}
      showAuthControls={false}
    >
      {realm.password && (
        <form
          id="kc-form-login"
          action={url.loginAction}
          method="post"
          noValidate
          onSubmit={handleSubmit}
        >
          {isPasswordStep ? (
            <FieldGroup className="gap-5">
              {emailFromKeycloak === undefined ? (
                <LoginAttemptedUser
                  email={email}
                  switchLabel={msg("loginRestart")}
                  onSwitch={switchUser}
                />
              ) : (
                <LoginAttemptedUser
                  email={email}
                  switchLabel={msg("loginRestart")}
                  switchHref={url.loginRestartFlowUrl}
                />
              )}
              {!usernameHidden && (
                <Input type="hidden" name="username" value={email} />
              )}

              <Field data-invalid={hasCredentialsError}>
                <AppFieldLabel htmlFor="password" required>
                  {msg("loginPassword")}
                </AppFieldLabel>
                <LoginPasswordInput
                  id="password"
                  name="password"
                  autoComplete="current-password"
                  autoFocus
                  required
                  aria-invalid={hasCredentialsError}
                  aria-describedby={
                    hasCredentialsError ? credentialsErrorId : undefined
                  }
                  i18n={i18n}
                />
                {credentialsError !== undefined && (
                  <FieldError id={credentialsErrorId}>
                    {credentialsError}
                  </FieldError>
                )}
              </Field>

              {appHref !== undefined && (
                <AppButton
                  variant="outline"
                  size="lg"
                  nativeButton={false}
                  render={<a href={appHref} />}
                >
                  {msg("backToApplication")}
                </AppButton>
              )}

              {realm.resetPasswordAllowed && (
                <div className="flex items-center gap-3">
                  <AppButton
                    variant="link"
                    size="sm"
                    nativeButton={false}
                    render={<a href={url.loginResetCredentialsUrl} />}
                    className="ml-auto h-auto px-0"
                  >
                    {msg("loginForgotPassword")}
                  </AppButton>
                </div>
              )}

              <Input
                type="hidden"
                id="id-hidden-input"
                name="credentialId"
                value={auth.selectedCredential}
              />
              <AppButton
                type="submit"
                variant="brand"
                size="lg"
                id="kc-login"
                name="login"
                disabled={isSubmitting}
                className="w-full"
              >
                {isSubmitting && <Spinner aria-hidden />}
                {isSubmitting ? msg("loginSubmitting") : msg("loginSubmit")}
              </AppButton>
            </FieldGroup>
          ) : (
            <FieldGroup className="gap-5">
              <Field data-invalid={hasEmailError}>
                <AppFieldLabel htmlFor="username" required>
                  {msg("loginEmail")}
                </AppFieldLabel>
                {/* Com o name "username" do Keycloak, para o gerenciador de
                    senhas reconhecer o campo; a etapa não envia o formulário. */}
                <Input
                  id="username"
                  name="username"
                  type="text"
                  inputMode="email"
                  value={typedEmail}
                  onChange={(event) => setTypedEmail(event.target.value)}
                  placeholder={msgStr("loginEmailPlaceholder")}
                  autoComplete="username"
                  autoFocus
                  required
                  aria-invalid={hasEmailError}
                  aria-describedby={hasEmailError ? emailErrorId : undefined}
                />
                {hasEmailError && (
                  <FieldError id={emailErrorId}>
                    {msg("loginEmailInvalid")}
                  </FieldError>
                )}
              </Field>
              <AppButton
                type="submit"
                variant="brand"
                size="lg"
                className="w-full"
              >
                {msg("loginContinue")}
              </AppButton>
            </FieldGroup>
          )}
        </form>
      )}

      <p className="text-balance text-center text-muted-foreground text-sm">
        {msg("loginNoAccess")}
      </p>
    </LoginLayout>
  )
}
