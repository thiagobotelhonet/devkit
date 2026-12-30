import { ArrowLeftIcon, MailIcon } from "lucide-react"
import { AppButton } from "@/shared/components/app-button"
import { LoginLayout } from "../components/login-layout"
import { LoginNotice } from "../components/login-notice"
import type { KcContext } from "../KcContext"
import type { I18n } from "../login.i18n"
import { firstFilledUrl, loginExitUrl } from "../login.utils"

type LoginVerifyEmailPageProps = {
  kcContext: Extract<KcContext, { pageId: "login-verify-email.ftl" }>
  i18n: I18n
}

export function LoginVerifyEmailPage({
  kcContext,
  i18n,
}: LoginVerifyEmailPageProps) {
  const { url, user } = kcContext
  const { msg, msgStr } = i18n

  // A escolha da redação é da página: a chave parametrizada sairia com um buraco
  // no lugar do endereço quando o Keycloak não manda `user`.
  const email = user?.email
  const instruction =
    email === undefined || email.trim() === ""
      ? msgStr("emailVerifyInstructionNoAddress")
      : msgStr("emailVerifyInstruction1", email)

  const resendHref = firstFilledUrl(url.loginAction)
  const loginHref = loginExitUrl(kcContext)

  return (
    <LoginLayout
      kcContext={kcContext}
      i18n={i18n}
      title={msg("emailVerifyTitle")}
      showMessage={false}
    >
      <LoginNotice
        tone="info"
        message={instruction}
        actions={
          <>
            {resendHref !== undefined && (
              <AppButton
                variant="brand"
                size="lg"
                nativeButton={false}
                render={<a href={resendHref} />}
              >
                <MailIcon />
                {msg("emailVerifyInstruction3")}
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
        }
      >
        <p className="text-muted-foreground text-sm">
          {msg("emailVerifyInstruction2")}
        </p>
      </LoginNotice>
    </LoginLayout>
  )
}
