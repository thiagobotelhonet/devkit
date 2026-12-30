import { i18nBuilder } from "keycloakify/login"
import type { ThemeName } from "../kc.gen"

// O Keycloakify avalia o objeto de withCustomTranslations sozinho, no build,
// para gerar os messages_*.properties que o servidor usa. Por isso os textos
// ficam literais: um import ou um spread aqui apaga todas as traduções do tema
// sem erro. Só pt-BR, o único idioma do realm (RN-AUT-03).
const { useI18n, ofTypeI18n } = i18nBuilder
  .withThemeName<ThemeName>()
  .withCustomTranslations({
    "pt-BR": {
      // Painel ao lado do formulário: textos de exemplo, para o produto trocar
      // pelo que ele oferece.
      showcaseEyebrow: "Acesso seguro",
      showcaseHeadline: "Tudo o que a sua equipe precisa, num só lugar.",
      showcaseSignIn:
        "Entre com e-mail e senha e, quando pedido, um código de verificação.",
      showcaseAccess:
        "Quem administra decide quem entra e quando o acesso acaba.",
      showcaseDevices: "Funciona no navegador do computador e do celular.",
      showcaseFooter: "© Devkit Produto",
      // Página de entrada e página de senha (RN-AUT-04 a RN-AUT-06, RN-AUT-34).
      loginHeading: "Entrar no Devkit Produto",
      loginEmail: "E-mail",
      loginEmailPlaceholder: "nome@empresa.com.br",
      loginEmailInvalid: "Informe o seu e-mail, como nome@empresa.com.br.",
      loginContinue: "Continuar",
      loginNoAccess:
        "Já usa o Devkit Produto e está sem acesso? Fale com quem administra o sistema.",
      loginRestart: "Trocar de usuário",
      loginPassword: "Senha",
      loginForgotPassword: "Esqueceu sua senha?",
      loginSubmit: "Entrar",
      loginSubmitting: "Entrando…",
      passwordShow: "Mostrar senha",
      passwordHide: "Ocultar senha",
      capsLockOn: "A tecla de maiúsculas está ativada.",
      // Mensagens do Keycloak com o texto das regras
      // (RN-AUT-05 a RN-AUT-14 e RN-AUT-31). O Keycloak manda o texto já
      // resolvido, e o tema reconhece a mensagem comparando com estes textos.
      invalidUserMessage: "E-mail ou senha inválidos.",
      invalidPasswordMessage: "E-mail ou senha inválidos.",
      // O texto padrão manda procurar um administrador, mas o bloqueio acaba
      // sozinho (RN-AUT-08).
      accountTemporarilyDisabledMessage:
        "Muitas tentativas de entrar em pouco tempo. Aguarde alguns minutos e tente de novo.",
      // A mesma, na página do código: o Keycloak usa outra chave nela.
      accountTemporarilyDisabledMessageTotp:
        "Muitas tentativas de entrar em pouco tempo. Aguarde alguns minutos e tente de novo.",
      invalidTotpMessage:
        "Código inválido. Use o próximo código que o aplicativo mostrar.",
      missingUsernameMessage: "Informe o e-mail.",
      emailSentMessage:
        "Se houver uma conta com este e-mail, enviamos um link para criar uma senha nova. Ele vale por 30 minutos.",
      accountUpdatedMessage: "Sua conta foi atualizada.",
      expiredActionMessage: "Este link expirou. Peça um novo na tela de login.",
      expiredActionTokenNoSessionMessage:
        "Este link expirou. Peça um novo na tela de login.",
      expiredActionTokenSessionExistsMessage:
        "Este link expirou. Peça um novo na tela de login.",
      // {0} é o número da política do realm (RN-AUT-11).
      invalidPasswordMinLengthMessage: "Use pelo menos {0} caracteres.",
      invalidPasswordMaxLengthMessage: "Use no máximo {0} caracteres.",
      invalidPasswordNotEmailMessage: "A senha não pode ser o seu e-mail.",
      invalidPasswordHistoryMessage: "Use uma senha diferente das {0} últimas.",
      cookieNotFoundMessage:
        "Para entrar no Devkit Produto, ative os cookies do navegador e tente de novo.",
      loginTimeout:
        "O tempo para entrar acabou. Volte ao login e tente de novo.",
      expiredCodeMessage:
        "O tempo para entrar acabou. Volte ao login e tente de novo.",
      // Conta desativada, cadastro próprio pedido e console de conta fechado
      // caem no texto genérico (RN-AUT-31, RN-AUT-33, RN-AUT-38).
      accountDisabledMessage:
        "Não foi possível concluir o login. Volte ao login e tente de novo.",
      registrationNotAllowedMessage:
        "Não foi possível concluir o login. Volte ao login e tente de novo.",
      clientDisabledMessage:
        "Não foi possível concluir o login. Volte ao login e tente de novo.",
      loginErrorGeneric:
        "Não foi possível concluir o login. Volte ao login e tente de novo.",
      backToApplication: "Voltar para o Devkit Produto",
      // Página do código e cadastro do código, com textos próprios. O conjunto
      // em português do Keycloak fala em "código QR", "autenticador Mobile" e
      // "Ok".
      doSubmit: "Continuar",
      loginChooseAuthenticator: "Escolha como entrar",
      loginTotpStep2:
        "Abra o aplicativo autenticador e leia o código em imagem:",
      loginTotpStep3:
        "Digite o código de uso único que o aplicativo mostrar e conclua o cadastro.",
      loginTotpScanBarcode: "Ler o código em imagem?",
      loginTotpUnableToScan: "Não consegue ler o código em imagem?",
      loginTotpQrCodeAlt:
        "Código em imagem para ler no aplicativo autenticador",
      configureTotpMessage:
        "Cadastre o aplicativo autenticador para ativar a sua conta.",
      // O Keycloak manda o nome dos aplicativos como chave de mensagem em
      // totp.supportedApplications.
      totpAppFreeOTPName: "FreeOTP",
      totpAppGoogleName: "Google Authenticator",
      totpAppMicrosoftAuthenticatorName: "Microsoft Authenticator",
      // "Esqueceu a senha?" (RN-AUT-12).
      resetPasswordHeading: "Esqueceu a senha?",
      resetPasswordDescription:
        "Enviaremos para o seu e-mail um link para criar uma senha nova.",
      resetPasswordSubmit: "Enviar link",
      resetPasswordSubmitting: "Enviando…",
      backToLogin: "Voltar para a tela de acesso",
      // Criar a senha (RN-AUT-11). Os dois avisos do Keycloak ficam aqui
      // para a página reconhecê-los e escondê-los: o título já diz o que fazer.
      updatePasswordHeading: "Crie uma senha nova",
      updatePasswordDescription:
        "Defina a senha que você vai usar para entrar no Devkit Produto.",
      updatePasswordNew: "Senha nova",
      updatePasswordConfirm: "Repita a senha nova",
      updatePasswordLogoutOthers: "Sair dos outros dispositivos",
      updatePasswordSubmit: "Salvar senha",
      updatePasswordSubmitting: "Salvando…",
      resetPasswordMessage: "Você precisa mudar sua senha.",
      updatePasswordMessage:
        "Você precisa mudar sua senha para ativar sua conta.",
      // Regras de senha que o realm não usa caem no texto genérico
      // (RN-AUT-31). Literais, como todo este objeto.
      invalidPasswordNotUsernameMessage:
        "Não foi possível concluir o login. Volte ao login e tente de novo.",
      invalidPasswordGenericMessage:
        "Não foi possível concluir o login. Volte ao login e tente de novo.",
      invalidPasswordMinDigitsMessage:
        "Não foi possível concluir o login. Volte ao login e tente de novo.",
      invalidPasswordMinLowerCaseCharsMessage:
        "Não foi possível concluir o login. Volte ao login e tente de novo.",
      invalidPasswordMinUpperCaseCharsMessage:
        "Não foi possível concluir o login. Volte ao login e tente de novo.",
      invalidPasswordMinSpecialCharsMessage:
        "Não foi possível concluir o login. Volte ao login e tente de novo.",
      invalidPasswordNotContainsUsernameMessage:
        "Não foi possível concluir o login. Volte ao login e tente de novo.",
      invalidPasswordRegexPatternMessage:
        "Não foi possível concluir o login. Volte ao login e tente de novo.",
      invalidPasswordBlacklistedMessage:
        "Não foi possível concluir o login. Volte ao login e tente de novo.",
      // Páginas de erro, de informação e de página expirada (RN-AUT-31), com
      // textos próprios. O conjunto em português do Keycloak traz "Sentimos
      // muito...", "&laquo;" e o título da conta atualizada em inglês.
      errorTitle: "Não foi possível continuar",
      proceedWithAction: "Prosseguir com a ação",
      accountUpdatedTitle: "Sua conta foi atualizada.",
      pageExpiredMsg1: "Reiniciar o acesso e começar de novo",
      pageExpiredMsg2: "Continuar de onde você parou",
      // Verificação de e-mail, perfil e escolha do método.
      emailVerifyInstruction1:
        "Enviamos para {0} um e-mail com as instruções para confirmar o seu endereço.",
      // Usada quando o Keycloak não manda o endereço: a chave acima sairia com
      // um buraco no lugar do e-mail.
      emailVerifyInstructionNoAddress:
        "Enviamos para o seu e-mail as instruções para confirmar o endereço.",
      emailVerifyInstruction2: "Não recebeu o e-mail?",
      emailVerifyInstruction3: "Reenviar o e-mail",
      // {1} é o mínimo e {2} o máximo de caracteres, como o Keycloak os manda.
      "error-user-attribute-required": "Preencha este campo.",
      "error-invalid-length-too-short": "Use pelo menos {1} caracteres.",
      "error-invalid-length-too-long": "Use no máximo {2} caracteres.",
      shouldMatchPattern: "Este valor não está no formato aceito.",
      "password-help-text": "Entre digitando a sua senha.",
      "auth-username-password-form-help-text":
        "Entre digitando o seu e-mail e a sua senha.",
    },
  })
  .build()

type I18n = typeof ofTypeI18n

export { type I18n, useI18n }
