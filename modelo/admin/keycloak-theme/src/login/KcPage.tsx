import DefaultPage from "keycloakify/login/DefaultPage"
import DefaultTemplate from "keycloakify/login/Template"
import { lazy, Suspense } from "react"
import type { KcContext } from "./KcContext"
import { useI18n } from "./login.i18n"

const UserProfileFormFields = lazy(
  () => import("keycloakify/login/UserProfileFormFields")
)
const LoginPage = lazy(() =>
  import("./pages/login-page").then((module) => ({
    default: module.LoginPage,
  }))
)
const LoginOtpPage = lazy(() =>
  import("./pages/login-otp-page").then((module) => ({
    default: module.LoginOtpPage,
  }))
)
const LoginConfigTotpPage = lazy(() =>
  import("./pages/login-config-totp-page").then((module) => ({
    default: module.LoginConfigTotpPage,
  }))
)
const LoginResetPasswordPage = lazy(() =>
  import("./pages/login-reset-password-page").then((module) => ({
    default: module.LoginResetPasswordPage,
  }))
)
const LoginUpdatePasswordPage = lazy(() =>
  import("./pages/login-update-password-page").then((module) => ({
    default: module.LoginUpdatePasswordPage,
  }))
)
const InfoPage = lazy(() =>
  import("./pages/info-page").then((module) => ({
    default: module.InfoPage,
  }))
)
const ErrorPage = lazy(() =>
  import("./pages/error-page").then((module) => ({
    default: module.ErrorPage,
  }))
)
const LoginPageExpiredPage = lazy(() =>
  import("./pages/login-page-expired-page").then((module) => ({
    default: module.LoginPageExpiredPage,
  }))
)
const LoginVerifyEmailPage = lazy(() =>
  import("./pages/login-verify-email-page").then((module) => ({
    default: module.LoginVerifyEmailPage,
  }))
)
const LoginUpdateProfilePage = lazy(() =>
  import("./pages/login-update-profile-page").then((module) => ({
    default: module.LoginUpdateProfilePage,
  }))
)
const LogoutConfirmPage = lazy(() =>
  import("./pages/logout-confirm-page").then((module) => ({
    default: module.LogoutConfirmPage,
  }))
)
const SelectAuthenticatorPage = lazy(() =>
  import("./pages/select-authenticator-page").then((module) => ({
    default: module.SelectAuthenticatorPage,
  }))
)

export default function KcPage({ kcContext }: { kcContext: KcContext }) {
  const { i18n } = useI18n({ kcContext })

  return (
    <Suspense>
      {(() => {
        switch (kcContext.pageId) {
          case "login.ftl":
            return <LoginPage kcContext={kcContext} i18n={i18n} />
          case "login-otp.ftl":
            return <LoginOtpPage kcContext={kcContext} i18n={i18n} />
          case "login-config-totp.ftl":
            return <LoginConfigTotpPage kcContext={kcContext} i18n={i18n} />
          case "login-reset-password.ftl":
            return <LoginResetPasswordPage kcContext={kcContext} i18n={i18n} />
          case "login-update-password.ftl":
            return <LoginUpdatePasswordPage kcContext={kcContext} i18n={i18n} />
          case "info.ftl":
            return <InfoPage kcContext={kcContext} i18n={i18n} />
          case "error.ftl":
            return <ErrorPage kcContext={kcContext} i18n={i18n} />
          case "login-page-expired.ftl":
            return <LoginPageExpiredPage kcContext={kcContext} i18n={i18n} />
          case "login-verify-email.ftl":
            return <LoginVerifyEmailPage kcContext={kcContext} i18n={i18n} />
          case "login-update-profile.ftl":
            return <LoginUpdateProfilePage kcContext={kcContext} i18n={i18n} />
          case "logout-confirm.ftl":
            return <LogoutConfirmPage kcContext={kcContext} i18n={i18n} />
          case "select-authenticator.ftl":
            return <SelectAuthenticatorPage kcContext={kcContext} i18n={i18n} />
          default:
            return (
              <DefaultPage
                kcContext={kcContext}
                i18n={i18n}
                classes={{}}
                Template={DefaultTemplate}
                doUseDefaultCss
                UserProfileFormFields={UserProfileFormFields}
                doMakeUserConfirmPassword
              />
            )
        }
      })()}
    </Suspense>
  )
}
