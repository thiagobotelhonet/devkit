import { ArrowLeftIcon } from "lucide-react"
import { AppButton } from "@/shared/components/app-button"
import { Input } from "@/shared/components/ui/input"
import { Spinner } from "@/shared/components/ui/spinner"
import { LoginLayout } from "../components/login-layout"
import type { KcContext } from "../KcContext"
import type { I18n } from "../login.i18n"
import { freshLoginUrl } from "../login.utils"
import { useSubmitting } from "../use-submit-state"

type LogoutConfirmPageProps = {
  kcContext: Extract<KcContext, { pageId: "logout-confirm.ftl" }>
  i18n: I18n
}

export function LogoutConfirmPage({ kcContext, i18n }: LogoutConfirmPageProps) {
  const { url, logoutConfirm } = kcContext
  const { msg } = i18n
  const [isSubmitting, setIsSubmitting] = useSubmitting()

  // Quem não confirma a saída continua logado: a volta leva ao Devkit Produto, e não à
  // página de entrada.
  const appHref = logoutConfirm.skipLink ? undefined : freshLoginUrl(kcContext)

  return (
    <LoginLayout
      kcContext={kcContext}
      i18n={i18n}
      title={msg("logoutConfirmTitle")}
      description={msg("logoutConfirmHeader")}
    >
      {/* O envio vai para o endereço de confirmação da saída, e não para o do login. */}
      <form
        id="kc-logout-confirm-form"
        action={url.logoutConfirmAction}
        method="post"
        noValidate
        onSubmit={() => setIsSubmitting(true)}
      >
        <Input type="hidden" name="session_code" value={logoutConfirm.code} />
        {/* O botão fica desabilitado no envio, e botão desabilitado não é enviado: o campo garante a confirmação. */}
        <Input type="hidden" name="confirmLogout" value="on" />
        <AppButton
          type="submit"
          id="kc-logout"
          variant="brand"
          size="lg"
          disabled={isSubmitting}
          className="w-full"
        >
          {isSubmitting && <Spinner aria-hidden />}
          {msg("doLogout")}
        </AppButton>
      </form>

      {appHref !== undefined && (
        <AppButton
          variant="link"
          nativeButton={false}
          render={<a href={appHref} />}
          className="self-start px-0"
        >
          <ArrowLeftIcon />
          {msg("backToApplication")}
        </AppButton>
      )}
    </LoginLayout>
  )
}
