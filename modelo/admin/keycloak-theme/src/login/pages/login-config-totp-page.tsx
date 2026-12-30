import { useState } from "react"
import { AppButton } from "@/shared/components/app-button"
import { AppCheckboxField } from "@/shared/components/form/app-checkbox-field"
import { AppFieldLabel } from "@/shared/components/form/app-field-label"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
} from "@/shared/components/ui/field"
import { Input } from "@/shared/components/ui/input"
import { Spinner } from "@/shared/components/ui/spinner"
import { LoginLayout } from "../components/login-layout"
import type { KcContext } from "../KcContext"
import type { I18n } from "../login.i18n"
import { loginErrorMessage, toPlainText } from "../login.utils"
import { useSubmitState } from "../use-submit-state"

const codeErrorId = "input-error-totp"
const codeDescriptionId = "totp-description"
const deviceNameErrorId = "input-error-userLabel"
const deviceNameDescriptionId = "userLabel-description"

type LoginConfigTotpPageProps = {
  kcContext: Extract<KcContext, { pageId: "login-config-totp.ftl" }>
  i18n: I18n
}

/**
 * Cadastro do código de 6 dígitos, para a conta que ainda não tem um
 * (RN-AUT-09, RN-AUT-35).
 */
export function LoginConfigTotpPage({
  kcContext,
  i18n,
}: LoginConfigTotpPageProps) {
  const { url, totp, mode, isAppInitiatedAction, messagesPerField } = kcContext
  const { msg, msgStr, advancedMsg } = i18n
  const { isSaving, isBusy, onSubmit, onCancelClick } = useSubmitState()
  const [logoutOtherSessions, setLogoutOtherSessions] = useState(false)

  // O Keycloak devolve o erro do código em "totp" nas duas páginas do código, e
  // o do nome do dispositivo em "userLabel". Texto fora das regras vira o
  // genérico (RN-AUT-31).
  const hasCodeError = messagesPerField.existsError("totp")
  const hasDeviceNameError = messagesPerField.existsError("userLabel")
  const codeError = hasCodeError
    ? loginErrorMessage(toPlainText(messagesPerField.get("totp")), msgStr)
    : undefined
  const deviceNameError = hasDeviceNameError
    ? loginErrorMessage(toPlainText(messagesPerField.get("userLabel")), msgStr)
    : undefined
  const isDeviceNameRequired = totp.otpCredentials.length >= 1

  return (
    <LoginLayout
      kcContext={kcContext}
      i18n={i18n}
      title={msg("loginTotpTitle")}
      showMessage={!(hasCodeError || hasDeviceNameError)}
    >
      <div className="flex flex-col gap-2">
        <p className="text-muted-foreground text-sm">{msg("loginTotpStep1")}</p>
        <ul className="list-disc pl-5 text-muted-foreground text-sm">
          {totp.supportedApplications.map((application) => (
            <li key={application}>{advancedMsg(application)}</li>
          ))}
        </ul>
      </div>

      {mode === "manual" ? (
        <div className="flex flex-col gap-3">
          <p className="text-muted-foreground text-sm">
            {msg("loginTotpManualStep2")}
          </p>
          <p className="rounded-lg border bg-muted/40 px-3 py-2 font-mono text-sm break-all">
            {totp.totpSecretEncoded}
          </p>
          <p className="text-muted-foreground text-sm">
            {msg("loginTotpManualStep3")}
          </p>
          <dl className="flex flex-col gap-1 text-sm">
            <div className="flex gap-2">
              <dt className="text-muted-foreground">{msg("loginTotpType")}</dt>
              <dd>{msg(`loginTotp.${totp.policy.type}`)}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="text-muted-foreground">
                {msg("loginTotpAlgorithm")}
              </dt>
              <dd>{totp.policy.getAlgorithmKey()}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="text-muted-foreground">
                {msg("loginTotpDigits")}
              </dt>
              <dd>{totp.policy.digits}</dd>
            </div>
            <div className="flex gap-2">
              {totp.policy.type === "totp" ? (
                <>
                  <dt className="text-muted-foreground">
                    {msg("loginTotpInterval")}
                  </dt>
                  <dd>{totp.policy.period}</dd>
                </>
              ) : (
                <>
                  <dt className="text-muted-foreground">
                    {msg("loginTotpCounter")}
                  </dt>
                  <dd>{totp.policy.initialCounter}</dd>
                </>
              )}
            </div>
          </dl>
          <AppButton
            variant="link"
            nativeButton={false}
            render={<a href={totp.qrUrl} />}
            className="self-start px-0"
          >
            {msg("loginTotpScanBarcode")}
          </AppButton>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-muted-foreground text-sm">
            {msg("loginTotpStep2")}
          </p>
          <img
            alt={msgStr("loginTotpQrCodeAlt")}
            className="size-48 self-start rounded-lg border bg-card p-2"
            src={`data:image/png;base64, ${totp.totpSecretQrCode}`}
          />
          <AppButton
            variant="link"
            nativeButton={false}
            render={<a href={totp.manualUrl} />}
            className="self-start px-0"
          >
            {msg("loginTotpUnableToScan")}
          </AppButton>
        </div>
      )}

      {/* Sem validação do navegador (FRM-19): quem valida é o Keycloak, e o balão
          nativo bloquearia o cancelar, que sai com o código ainda vazio. */}
      <form
        id="kc-totp-settings-form"
        action={url.loginAction}
        method="post"
        noValidate
        onSubmit={onSubmit}
      >
        <FieldGroup className="gap-5">
          <Field data-invalid={hasCodeError}>
            <AppFieldLabel htmlFor="totp" required>
              {msg("authenticatorCode")}
            </AppFieldLabel>
            <FieldDescription id={codeDescriptionId}>
              {msg("loginTotpStep3")}
            </FieldDescription>
            <Input
              id="totp"
              name="totp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              required
              aria-invalid={hasCodeError}
              aria-describedby={
                hasCodeError
                  ? `${codeDescriptionId} ${codeErrorId}`
                  : codeDescriptionId
              }
            />
            {codeError !== undefined && (
              <FieldError id={codeErrorId}>{codeError}</FieldError>
            )}
          </Field>

          <Input
            type="hidden"
            id="totpSecret"
            name="totpSecret"
            value={totp.totpSecret}
          />
          {/* Sem `name`, como no formulário do Keycloak: o modo viaja na URL dos links de alternar. */}
          {mode && <Input type="hidden" id="mode" value={mode} />}

          <Field data-invalid={hasDeviceNameError}>
            <AppFieldLabel htmlFor="userLabel" required={isDeviceNameRequired}>
              {msg("loginTotpDeviceName")}
            </AppFieldLabel>
            <FieldDescription id={deviceNameDescriptionId}>
              {msg("loginTotpStep3DeviceName")}
            </FieldDescription>
            <Input
              id="userLabel"
              name="userLabel"
              type="text"
              autoComplete="off"
              required={isDeviceNameRequired}
              aria-invalid={hasDeviceNameError}
              aria-describedby={
                hasDeviceNameError
                  ? `${deviceNameDescriptionId} ${deviceNameErrorId}`
                  : deviceNameDescriptionId
              }
            />
            {deviceNameError !== undefined && (
              <FieldError id={deviceNameErrorId}>{deviceNameError}</FieldError>
            )}
          </Field>

          <AppCheckboxField
            id="logout-sessions"
            name="logout-sessions"
            label={msgStr("logoutOtherSessions")}
            checked={logoutOtherSessions}
            onCheckedChange={setLogoutOtherSessions}
          />

          <div className="flex flex-col gap-2">
            <AppButton
              type="submit"
              id="saveTOTPBtn"
              variant="brand"
              size="lg"
              disabled={isBusy}
              className="w-full"
            >
              {isSaving && <Spinner aria-hidden />}
              {msg("doSubmit")}
            </AppButton>
            {isAppInitiatedAction && (
              <AppButton
                type="submit"
                id="cancelTOTPBtn"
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
