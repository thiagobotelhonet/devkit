// Realm devkit-produto: o que as regras da autenticação fixam no infra/keycloak/realm.json (regras RN-AUT-* de
// docs/regras/autenticacao.md) e o realm local derivado dele. Funções puras: o init-local, o update-local-keycloak e o
// update-local-web-client só as chamam.

const expected = {
  loginTheme: 'devkit-produto',
  internationalizationEnabled: true,
  defaultLocale: 'pt-BR',
  registrationAllowed: false,
  rememberMe: false,
  resetPasswordAllowed: true,
  accessCodeLifespanLogin: 1800,
  accessCodeLifespanUserAction: 300,
  bruteForceProtected: true,
  failureFactor: 5,
  waitIncrementSeconds: 60,
  maxFailureWaitSeconds: 900,
  maxDeltaTimeSeconds: 43200,
  permanentLockout: false,
  bruteForceStrategy: 'MULTIPLE',
  maxTemporaryLockouts: 0,
  quickLoginCheckMilliSeconds: 1000,
  minimumQuickLoginWaitSeconds: 60,
  passwordPolicy: 'length(12) and maxLength(64) and notEmail and passwordHistory(3)',
  otpPolicyType: 'totp',
  otpPolicyDigits: 6,
  otpPolicyPeriod: 30,
  otpPolicyAlgorithm: 'HmacSHA1',
  // Aceita também o código da janela vizinha (a anterior e a seguinte): quem lê o código no fim da janela e o envia
  // na seguinte entra (RN-AUT-09). Declarar a política sem este campo deixa o Keycloak com 0.
  otpPolicyLookAheadWindow: 1,
  browserFlow: 'devkit-produto-browser',
  resetCredentialsFlow: 'devkit-produto-reset-credentials',
  // Sessão (RN-AUT-21): termina com 30 minutos sem renovar ou 8 horas depois do login. O acesso de 5 minutos é o prazo
  // em que o perfil retirado e a saída dos outros dispositivos chegam à sessão aberta (RN-AUT-24, RN-AUT-27).
  ssoSessionIdleTimeout: 1800,
  ssoSessionMaxLifespan: 28800,
  accessTokenLifespan: 300,
};

const resetLinkAttribute = 'actionTokenGeneratedByUserLifespan.reset-credentials';
const defaultRoles = 'default-roles-devkit-produto';
// Origem do front no client do BFF: um marcador, sem porta fixa. O init-local e o update-local-web-client o trocam pela
// porta do front do .env (scripts/lib/ports.mjs); um Keycloak que importe o arquivo direto o resolve pela variável dele.
export const webOriginMarker = '${DEVKIT_PRODUTO_WEB_ORIGIN}';

function executionsOf(realm, alias) {
  return realm.authenticationFlows?.find(f => f.alias === alias)?.authenticationExecutions ?? [];
}

function requirementOf(realm, alias, authenticator) {
  return executionsOf(realm, alias).find(e => e.authenticator === authenticator)?.requirement;
}

export function realmFindings(realm) {
  const findings = [];
  const expect = (ok, message) => { if (!ok) findings.push(message); };

  for (const [field, value] of Object.entries(expected))
    expect(realm[field] === value, `${field} deve ser ${JSON.stringify(value)} (está ${JSON.stringify(realm[field])})`);
  expect(JSON.stringify(realm.supportedLocales) === '["pt-BR"]', 'supportedLocales deve ser só ["pt-BR"] (RN-AUT-03)');
  expect(realm.attributes?.[resetLinkAttribute] === '1800', `attributes.${resetLinkAttribute} deve ser "1800" (RN-AUT-14)`);

  const action = alias => realm.requiredActions?.find(a => a.alias === alias);
  expect(action('CONFIGURE_TOTP')?.enabled === true && action('CONFIGURE_TOTP')?.defaultAction === true,
    'requiredActions: CONFIGURE_TOTP habilitada e padrão (RN-AUT-09)');
  expect(action('UPDATE_PASSWORD')?.enabled === true && action('UPDATE_PASSWORD')?.defaultAction === false,
    'requiredActions: UPDATE_PASSWORD habilitada e não padrão (RN-AUT-14)');

  expect(requirementOf(realm, 'devkit-produto-browser', 'auth-cookie') === 'ALTERNATIVE', 'devkit-produto-browser: auth-cookie ALTERNATIVE');
  expect(executionsOf(realm, 'devkit-produto-browser').some(e => e.flowAlias === 'devkit-produto-browser forms' && e.requirement === 'ALTERNATIVE'),
    'devkit-produto-browser: subfluxo "devkit-produto-browser forms" ALTERNATIVE');
  expect(requirementOf(realm, 'devkit-produto-browser forms', 'auth-username-password-form') === 'REQUIRED',
    'devkit-produto-browser forms: auth-username-password-form REQUIRED (RN-AUT-04)');
  expect(requirementOf(realm, 'devkit-produto-browser forms', 'auth-otp-form') === 'REQUIRED',
    'devkit-produto-browser forms: auth-otp-form REQUIRED, código para toda conta (RN-AUT-09)');

  for (const authenticator of ['reset-credentials-choose-user', 'reset-credential-email', 'reset-password'])
    expect(requirementOf(realm, 'devkit-produto-reset-credentials', authenticator) === 'REQUIRED', `devkit-produto-reset-credentials: ${authenticator} REQUIRED`);
  expect(executionsOf(realm, 'devkit-produto-reset-credentials').filter(e => e.authenticatorFlow).every(e => e.requirement === 'DISABLED'),
    'devkit-produto-reset-credentials: subfluxo do código DISABLED, a troca de senha não mexe no código (RN-AUT-16)');
  const emailStep = executionsOf(realm, 'devkit-produto-reset-credentials').find(e => e.authenticator === 'reset-credential-email');
  const forceLogin = realm.authenticatorConfig?.find(c => c.alias === emailStep?.authenticatorConfig)?.config?.['force-login'];
  expect(forceLogin === 'true', 'devkit-produto-reset-credentials: reset-credential-email com force-login "true", sem sessão depois da troca (RN-AUT-09, RN-AUT-16)');

  const web = realm.clients?.find(c => c.clientId === 'devkit-produto-web');
  expect(JSON.stringify(web?.redirectUris) === JSON.stringify([`${webOriginMarker}/auth/callback`])
    && JSON.stringify(web?.webOrigins) === JSON.stringify([webOriginMarker]),
  `devkit-produto-web: retorno só em ${webOriginMarker}/auth/callback e origem só ${webOriginMarker}, sem porta fixa`);
  expect(realm.clients?.find(c => c.clientId === 'account-console')?.enabled === false, 'client account-console desligado (RN-AUT-38)');
  // Sem o client account declarado, a importação cria os clients padrão do console de conta e falha ao inserir o
  // account-console de novo.
  expect(realm.clients?.some(c => c.clientId === 'account') && Array.isArray(realm.roles?.client?.account),
    'client account declarado, com os papéis dele, junto do account-console (senão a importação do realm falha)');
  // O "Enviar e-mail de ações" do console de administração usa o client account.
  expect(realm.clients?.find(c => c.clientId === 'account')?.enabled !== false,
    'client account ligado: o e-mail de ações do console de administração depende dele');
  expect(realm.defaultRole?.name === defaultRoles, `defaultRole deve ser ${defaultRoles}`);
  const accountRoles = realm.roles?.realm?.find(r => r.name === defaultRoles)?.composites?.client?.account ?? [];
  expect(realm.roles?.realm?.some(r => r.name === defaultRoles) && !accountRoles.includes('manage-account') && !accountRoles.includes('manage-account-links'),
    `${defaultRoles} declarado, sem manage-account nem manage-account-links (RN-AUT-38)`);
  return findings;
}

// Fluxos do realm local: sem --otp, o código sai do login (RN-AUT-09).
function localFlows(realm, otp) {
  const flows = structuredClone(realm.authenticationFlows);
  if (!otp)
    for (const execution of flows.find(f => f.alias === 'devkit-produto-browser forms').authenticationExecutions)
      if (execution.authenticator === 'auth-otp-form') execution.requirement = 'DISABLED';
  return flows;
}

function localRequiredActions(realm, otp) {
  // Sem --otp, o local não automatiza o cadastro do código; a troca de senha fica, para o link de senha nova pedir a senha.
  return otp ? structuredClone(realm.requiredActions) : realm.requiredActions.filter(a => a.alias !== 'CONFIGURE_TOTP').map(a => ({ ...a }));
}

// O client do BFF com a origem do front no lugar do marcador e, quando dado, o segredo no lugar do dele.
export function localWebClient(realm, { webOrigin, secret }) {
  if (!/^https?:\/\/[^/]+$/.test(webOrigin ?? '')) throw new Error(`Origem do front inválida: ${webOrigin}.`);
  const client = structuredClone(realm.clients.find(c => c.clientId === 'devkit-produto-web'));
  const resolveOrigin = uri => uri.replaceAll(webOriginMarker, webOrigin);
  client.redirectUris = client.redirectUris.map(resolveOrigin);
  client.webOrigins = client.webOrigins.map(resolveOrigin);
  if (secret !== undefined) client.secret = secret;
  return client;
}

// A origem do front gravada no realm local (a do client do BFF), ou undefined.
export function webOriginOf(local) {
  return local.clients?.find(c => c.clientId === 'devkit-produto-web')?.webOrigins?.[0];
}

// O realm local com outra origem do front, no retorno do login e na origem do client do BFF: a FRONT_PORT do .env mudou
// depois do init-local.
export function withWebOrigin(local, webOrigin) {
  if (!/^https?:\/\/[^/]+$/.test(webOrigin ?? '')) throw new Error(`Origem do front inválida: ${webOrigin}.`);
  const from = webOriginOf(local);
  if (!from) throw new Error('O realm local não tem o client devkit-produto-web com uma origem.');
  const copy = structuredClone(local);
  const client = copy.clients.find(c => c.clientId === 'devkit-produto-web');
  const swap = uri => (uri === from || uri.startsWith(`${from}/`) ? webOrigin + uri.slice(from.length) : uri);
  client.redirectUris = client.redirectUris.map(swap);
  client.webOrigins = client.webOrigins.map(swap);
  return copy;
}

// developer: { id, password, totpSecret }. O segredo do código vai cru: o Keycloak usa os bytes dele como chave do HMAC.
// webOrigin: a origem do front (http://localhost:<FRONT_PORT>), no retorno do login e na origem do client do BFF.
export function localRealm(realm, { otp, developer, webOrigin }) {
  const local = structuredClone(realm);
  local.verifyEmail = false; // Ambiente isolado de desenvolvimento; produção exige SMTP e verificação.
  local.clients = realm.clients.map(c => (c.clientId === 'devkit-produto-web' ? localWebClient(realm, { webOrigin }) : structuredClone(c)));
  local.requiredActions = localRequiredActions(realm, otp);
  local.authenticationFlows = localFlows(realm, otp);
  const credentials = [{ type: 'password', value: developer.password, temporary: false }];
  if (otp)
    credentials.push({
      type: 'otp',
      userLabel: 'Laboratório',
      secretData: JSON.stringify({ value: developer.totpSecret }),
      credentialData: JSON.stringify({ subType: 'totp', digits: 6, counter: 0, period: 30, algorithm: 'HmacSHA1' }),
    });
  local.users = [{
    id: developer.id, username: 'developer', enabled: true, emailVerified: true,
    firstName: 'Conta', lastName: 'de desenvolvimento', email: 'developer@example.test',
    credentials, clientRoles: { 'devkit-produto-api': ['Administrator'] },
  }];
  return local;
}

// O que o update-local-keycloak aplica a um Keycloak já provisionado: os valores de topo, as ações obrigatórias que faltam,
// os fluxos e a configuração do login forçado. Usuários e clients ficam com os scripts próprios.
export function realmUpdate(realm, { otp }) {
  const fields = [...Object.keys(expected), 'supportedLocales', 'attributes'];
  const update = Object.fromEntries(fields.map(field => [field, structuredClone(realm[field])]));
  return {
    realm: update,
    requiredActions: localRequiredActions(realm, otp).filter(a => a.alias === 'UPDATE_PASSWORD' || otp),
    flows: localFlows(realm, otp),
    authenticatorConfig: structuredClone(realm.authenticatorConfig),
  };
}
