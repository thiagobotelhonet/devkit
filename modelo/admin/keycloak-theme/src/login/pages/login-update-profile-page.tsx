import { useState } from "react"
import { AppButton } from "@/shared/components/app-button"
import { FieldGroup } from "@/shared/components/ui/field"
import { Spinner } from "@/shared/components/ui/spinner"
import { LoginLayout } from "../components/login-layout"
import { LoginProfileFields } from "../components/login-profile-fields"
import type { KcContext } from "../KcContext"
import type { I18n } from "../login.i18n"
import { useSubmitState } from "../use-submit-state"

type LoginUpdateProfilePageProps = {
  kcContext: Extract<KcContext, { pageId: "login-update-profile.ftl" }>
  i18n: I18n
}

export function LoginUpdateProfilePage({
  kcContext,
  i18n,
}: LoginUpdateProfilePageProps) {
  const { url, isAppInitiatedAction, messagesPerField } = kcContext
  const { msg } = i18n
  const [isFormSubmittable, setIsFormSubmittable] = useState(false)
  const { isSaving, isBusy, onSubmit, onCancelClick } = useSubmitState()

  // A mensagem do topo só aparece quando o servidor a marca como global. O erro
  // de preenchimento chega também por campo, e o servidor junta o de todos eles
  // na mensagem comum: sem esta condição, o topo repetiria o que já está no
  // campo.
  const hasGlobalMessage = messagesPerField.exists("global")

  return (
    <LoginLayout
      kcContext={kcContext}
      i18n={i18n}
      title={msg("loginProfileTitle")}
      showMessage={hasGlobalMessage}
    >
      {/* Sem validação do navegador (FRM-19): quem valida é o Keycloak, e o balão
          nativo bloquearia o cancelar com campo obrigatório ainda vazio. */}
      <form
        id="kc-update-profile-form"
        action={url.loginAction}
        method="post"
        noValidate
        onSubmit={onSubmit}
      >
        <FieldGroup className="gap-5">
          <LoginProfileFields
            kcContext={kcContext}
            i18n={i18n}
            onIsFormSubmittableChange={setIsFormSubmittable}
          />

          <div className="flex flex-col gap-2">
            <AppButton
              type="submit"
              variant="brand"
              size="lg"
              disabled={!isFormSubmittable || isBusy}
              className="w-full"
            >
              {isSaving && <Spinner aria-hidden />}
              {msg("doSubmit")}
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
