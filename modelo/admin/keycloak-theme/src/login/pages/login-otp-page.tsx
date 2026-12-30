import { AppButton } from "@/shared/components/app-button"
import { AppFieldLabel } from "@/shared/components/form/app-field-label"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/shared/components/ui/field"
import { Input } from "@/shared/components/ui/input"
import { RadioGroup, RadioGroupItem } from "@/shared/components/ui/radio-group"
import { Spinner } from "@/shared/components/ui/spinner"
import { LoginLayout } from "../components/login-layout"
import type { KcContext } from "../KcContext"
import type { I18n } from "../login.i18n"
import { backToAppUrl, loginErrorMessage, toPlainText } from "../login.utils"
import { useSubmitting } from "../use-submit-state"

const codeErrorId = "input-error-otp"

type LoginOtpPageProps = {
  kcContext: Extract<KcContext, { pageId: "login-otp.ftl" }>
  i18n: I18n
}

/** Página do código de 6 dígitos, pedido em todo login (RN-AUT-09). */
export function LoginOtpPage({ kcContext, i18n }: LoginOtpPageProps) {
  const { url, otpLogin, messagesPerField } = kcContext
  const { msg, msgStr } = i18n
  const [isSubmitting, setIsSubmitting] = useSubmitting()

  // O campo se chama "otp", e o erro dele vem em "totp". O bloqueio por
  // tentativas também chega nele (RN-AUT-08).
  const hasCodeError = messagesPerField.existsError("totp")
  const codeError = hasCodeError
    ? loginErrorMessage(toPlainText(messagesPerField.get("totp")), msgStr)
    : undefined
  const appHref =
    codeError === undefined
      ? undefined
      : backToAppUrl(codeError, msgStr, kcContext)
  const canChooseCredential = otpLogin.userOtpCredentials.length > 1

  return (
    <LoginLayout
      kcContext={kcContext}
      i18n={i18n}
      title={msg("doLogIn")}
      showMessage={!hasCodeError}
    >
      <form
        id="kc-otp-login-form"
        action={url.loginAction}
        method="post"
        noValidate
        onSubmit={() => setIsSubmitting(true)}
      >
        <FieldGroup className="gap-5">
          {canChooseCredential && (
            <FieldSet>
              <FieldLegend variant="label">
                {msg("loginChooseAuthenticator")}
              </FieldLegend>
              <RadioGroup
                name="selectedCredentialId"
                defaultValue={otpLogin.selectedCredentialId}
              >
                {otpLogin.userOtpCredentials.map((credential) => (
                  <Field key={credential.id} orientation="horizontal">
                    <RadioGroupItem
                      id={`credential-${credential.id}`}
                      value={credential.id}
                    />
                    <FieldLabel
                      htmlFor={`credential-${credential.id}`}
                      className="font-normal"
                    >
                      {credential.userLabel}
                    </FieldLabel>
                  </Field>
                ))}
              </RadioGroup>
            </FieldSet>
          )}

          <Field data-invalid={hasCodeError}>
            <AppFieldLabel htmlFor="otp" required>
              {msg("loginOtpOneTime")}
            </AppFieldLabel>
            <Input
              id="otp"
              name="otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              required
              aria-invalid={hasCodeError}
              aria-describedby={hasCodeError ? codeErrorId : undefined}
            />
            {codeError !== undefined && (
              <FieldError id={codeErrorId}>{codeError}</FieldError>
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

          <AppButton
            type="submit"
            id="kc-login"
            name="login"
            variant="brand"
            size="lg"
            disabled={isSubmitting}
            className="w-full"
          >
            {isSubmitting && <Spinner aria-hidden />}
            {msg("doLogIn")}
          </AppButton>
        </FieldGroup>
      </form>
    </LoginLayout>
  )
}
