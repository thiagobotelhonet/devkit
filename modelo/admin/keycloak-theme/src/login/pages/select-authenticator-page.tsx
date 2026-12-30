import { AppButton } from "@/shared/components/app-button"
import { LoginLayout } from "../components/login-layout"
import type { KcContext } from "../KcContext"
import type { I18n } from "../login.i18n"

type SelectAuthenticatorPageProps = {
  kcContext: Extract<KcContext, { pageId: "select-authenticator.ftl" }>
  i18n: I18n
}

export function SelectAuthenticatorPage({
  kcContext,
  i18n,
}: SelectAuthenticatorPageProps) {
  const { url, auth } = kcContext
  const { msg, advancedMsg } = i18n

  return (
    <LoginLayout
      kcContext={kcContext}
      i18n={i18n}
      title={msg("loginChooseAuthenticator")}
    >
      {/* Um formulário só, com um botão de envio por opção. O `iconCssClass` que
          o Keycloak manda é ignorado: ele só funciona com o CSS padrão do
          Keycloak. */}
      <form
        id="kc-select-credential-form"
        action={url.loginAction}
        method="post"
        noValidate
      >
        <div className="flex flex-col gap-2">
          {auth.authenticationSelections.map((selection) => (
            <AppButton
              key={selection.authExecId}
              type="submit"
              name="authenticationExecution"
              value={selection.authExecId}
              variant="outline"
              size="lg"
              className="h-auto w-full flex-col items-start gap-1 py-3 text-left"
            >
              <span className="font-medium">
                {advancedMsg(selection.displayName)}
              </span>
              <span className="font-normal text-muted-foreground text-sm">
                {advancedMsg(selection.helpText)}
              </span>
            </AppButton>
          ))}
        </div>
      </form>
    </LoginLayout>
  )
}
