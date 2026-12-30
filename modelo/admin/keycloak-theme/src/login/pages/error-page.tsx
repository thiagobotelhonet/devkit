import { ArrowLeftIcon } from "lucide-react"
import { AppButton } from "@/shared/components/app-button"
import { LoginLayout } from "../components/login-layout"
import { LoginNotice } from "../components/login-notice"
import type { KcContext } from "../KcContext"
import type { I18n } from "../login.i18n"
import { errorPageExits, loginErrorMessage, toPlainText } from "../login.utils"

type ErrorPageProps = {
  kcContext: Extract<KcContext, { pageId: "error.ftl" }>
  i18n: I18n
}

/**
 * Página de erro do Keycloak: cookies desativados, link de senha nova vencido,
 * tempo esgotado, cadastro próprio e console de conta (RN-AUT-14, RN-AUT-31,
 * RN-AUT-38).
 */
export function ErrorPage({ kcContext, i18n }: ErrorPageProps) {
  const { message, skipLink } = kcContext
  const { msg, msgStr } = i18n

  // Esta página não recebe `url.loginAction`, então nada aqui envia dado.
  const text = loginErrorMessage(toPlainText(message.summary), msgStr)
  const { appHref, loginHref } = skipLink
    ? { appHref: undefined, loginHref: undefined }
    : errorPageExits(text, msgStr, kcContext)
  const hasActions = appHref !== undefined || loginHref !== undefined

  return (
    <LoginLayout
      kcContext={kcContext}
      i18n={i18n}
      title={msg("errorTitle")}
      showMessage={false}
      showAuthControls={false}
    >
      <LoginNotice
        tone="error"
        message={text}
        actions={
          hasActions && (
            <>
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
              {loginHref !== undefined && (
                <AppButton
                  variant="outline"
                  size="lg"
                  nativeButton={false}
                  render={<a href={loginHref} />}
                >
                  <ArrowLeftIcon />
                  {msg("backToLogin")}
                </AppButton>
              )}
            </>
          )
        }
      />
    </LoginLayout>
  )
}
