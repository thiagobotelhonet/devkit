import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localRealm, localWebClient, realmFindings, realmUpdate, webOriginMarker, webOriginOf, withWebOrigin } from '../lib/keycloak-realm.mjs';
import { defaultPorts, localAddresses } from '../lib/ports.mjs';

// Valores do realm de referência que as regras da autenticação fixam (docs/regras/autenticacao.md).
// O init-local e o update-local-keycloak derivam o realm local daqui.

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const reference = () => JSON.parse(readFileSync(resolve(root, 'infra/keycloak/realm.json'), 'utf8'));
const flow = (realm, alias) => realm.authenticationFlows.find(f => f.alias === alias);
const execution = (realm, alias, authenticator) => flow(realm, alias).authenticationExecutions.find(e => e.authenticator === authenticator);
const developer = { id: '00000000-0000-4000-8000-000000000001', password: 'senha-local-com-mais-de-doze', totpSecret: 'SEGREDOLABORATORIO12' };
const webOrigin = localAddresses(defaultPorts()).front;

test('o realm de referência cumpre os valores das regras', () => {
  assert.deepEqual(realmFindings(reference()), []);
});

test('cada valor de topo fora do contrato vira um achado com o campo', () => {
  const cases = {
    loginTheme: 'keycloak', internationalizationEnabled: false, defaultLocale: 'en', registrationAllowed: true,
    rememberMe: true, resetPasswordAllowed: false, accessCodeLifespanLogin: 3600, accessCodeLifespanUserAction: 1800,
    bruteForceProtected: false, failureFactor: 3, waitIncrementSeconds: 30, maxFailureWaitSeconds: 600,
    maxDeltaTimeSeconds: 3600, permanentLockout: true, bruteForceStrategy: 'LINEAR', maxTemporaryLockouts: 3,
    quickLoginCheckMilliSeconds: 500, minimumQuickLoginWaitSeconds: 30, otpPolicyDigits: 8, otpPolicyPeriod: 60,
    otpPolicyAlgorithm: 'HmacSHA256', otpPolicyType: 'hotp', otpPolicyLookAheadWindow: 0,
    passwordPolicy: 'length(8)', browserFlow: 'browser', resetCredentialsFlow: 'reset credentials',
    // RN-AUT-21: 30 minutos sem uso, 8 horas desde o login e acesso de 5 minutos (RN-AUT-24, RN-AUT-27).
    ssoSessionIdleTimeout: 3600, ssoSessionMaxLifespan: 36000, accessTokenLifespan: 600,
  };
  for (const [field, value] of Object.entries(cases)) {
    const realm = reference();
    realm[field] = value;
    assert.ok(realmFindings(realm).some(f => f.includes(field)), `${field} = ${JSON.stringify(value)} deveria reprovar`);
  }
});

test('idioma só pt-BR', () => {
  const realm = reference();
  realm.supportedLocales = ['pt-BR', 'en'];
  assert.ok(realmFindings(realm).some(f => f.includes('supportedLocales')));
});

test('link de senha nova de 30 minutos', () => {
  const realm = reference();
  realm.attributes['actionTokenGeneratedByUserLifespan.reset-credentials'] = '300';
  assert.ok(realmFindings(realm).some(f => f.includes('actionTokenGeneratedByUserLifespan.reset-credentials')));
});

test('o login exige o código para toda conta', () => {
  const realm = reference();
  execution(realm, 'devkit-produto-browser forms', 'auth-otp-form').requirement = 'CONDITIONAL';
  assert.ok(realmFindings(realm).some(f => f.includes('auth-otp-form')));
});

test('a troca de senha não mexe no código e não deixa a pessoa logada', () => {
  const withOtpReset = reference();
  flow(withOtpReset, 'devkit-produto-reset-credentials').authenticationExecutions.find(e => e.authenticatorFlow).requirement = 'CONDITIONAL';
  assert.ok(realmFindings(withOtpReset).some(f => f.includes('devkit-produto-reset-credentials')));

  const withoutForceLogin = reference();
  withoutForceLogin.authenticatorConfig.find(c => c.alias === 'devkit-produto-reset-force-login').config['force-login'] = 'false';
  assert.ok(realmFindings(withoutForceLogin).some(f => f.includes('force-login')));
});

test('ações obrigatórias: código como padrão, troca de senha registrada sem ser padrão', () => {
  const updatePasswordDefault = reference();
  updatePasswordDefault.requiredActions.find(a => a.alias === 'UPDATE_PASSWORD').defaultAction = true;
  assert.ok(realmFindings(updatePasswordDefault).some(f => f.includes('UPDATE_PASSWORD')));

  const withoutUpdatePassword = reference();
  withoutUpdatePassword.requiredActions = withoutUpdatePassword.requiredActions.filter(a => a.alias !== 'UPDATE_PASSWORD');
  assert.ok(realmFindings(withoutUpdatePassword).some(f => f.includes('UPDATE_PASSWORD')));
});

test('console de conta fechado (RN-AUT-38)', () => {
  const consoleOn = reference();
  consoleOn.clients.find(c => c.clientId === 'account-console').enabled = true;
  assert.ok(realmFindings(consoleOn).some(f => f.includes('account-console')));

  const withoutAccount = reference();
  withoutAccount.clients = withoutAccount.clients.filter(c => c.clientId !== 'account');
  assert.ok(realmFindings(withoutAccount).some(f => f.includes('client account declarado')));

  const accountOff = reference();
  accountOff.clients.find(c => c.clientId === 'account').enabled = false;
  assert.ok(realmFindings(accountOff).some(f => f.includes('client account ligado')));

  const manageAccount = reference();
  const defaults = manageAccount.roles.realm.find(r => r.name === 'default-roles-devkit-produto');
  defaults.composites.client = { account: ['manage-account'] };
  assert.ok(realmFindings(manageAccount).some(f => f.includes('manage-account')));
});

test('local sem --otp: sem código no login, sem cadastro obrigatório, com a troca de senha', () => {
  const realm = localRealm(reference(), { otp: false, developer, webOrigin });
  assert.equal(realm.verifyEmail, false);
  assert.deepEqual(realm.requiredActions.map(a => a.alias), ['UPDATE_PASSWORD']);
  assert.equal(execution(realm, 'devkit-produto-browser forms', 'auth-otp-form').requirement, 'DISABLED');
  assert.equal(realm.users[0].email, 'developer@example.test');
  assert.deepEqual(realm.users[0].credentials.map(c => c.type), ['password']);
});

test('com --otp: fluxo e ações como no realm de referência, conta developer com o código', () => {
  const realm = localRealm(reference(), { otp: true, developer, webOrigin });
  assert.deepEqual(realm.requiredActions, reference().requiredActions);
  assert.equal(execution(realm, 'devkit-produto-browser forms', 'auth-otp-form').requirement, 'REQUIRED');
  const otp = realm.users[0].credentials.find(c => c.type === 'otp');
  assert.equal(JSON.parse(otp.secretData).value, developer.totpSecret);
  assert.deepEqual(JSON.parse(otp.credentialData), { subType: 'totp', digits: 6, counter: 0, period: 30, algorithm: 'HmacSHA1' });
});

test('o realm local não altera o de referência', () => {
  const realm = reference();
  const before = JSON.stringify(realm);
  localRealm(realm, { otp: false, developer, webOrigin });
  assert.equal(JSON.stringify(realm), before);
});

test('realmUpdate leva ao Keycloak provisionado os valores do contrato e a troca de senha', () => {
  const update = realmUpdate(reference(), { otp: false });
  assert.equal(update.realm.loginTheme, 'devkit-produto');
  assert.equal(update.realm.passwordPolicy, reference().passwordPolicy);
  assert.equal(update.realm.accessCodeLifespanLogin, 1800);
  assert.equal(update.realm.browserFlow, 'devkit-produto-browser');
  assert.equal(update.realm.resetCredentialsFlow, 'devkit-produto-reset-credentials');
  assert.deepEqual(update.requiredActions.map(a => [a.alias, a.enabled, a.defaultAction]), [['UPDATE_PASSWORD', true, false]]);
  assert.equal(update.flows.find(f => f.alias === 'devkit-produto-browser forms').authenticationExecutions.find(e => e.authenticator === 'auth-otp-form').requirement, 'DISABLED');
  assert.ok(!('users' in update.realm) && !('clients' in update.realm), 'o update não mexe em usuários nem em clients');
});

test('o client do front não tem porta fixa: o retorno e a origem vêm do marcador', () => {
  const realm = reference();
  realm.clients.find(c => c.clientId === 'devkit-produto-web').redirectUris = ['http://localhost:4000/auth/callback'];
  assert.ok(realmFindings(realm).some(f => f.includes(webOriginMarker)));
});

test('o realm local e o client atualizado voltam ao front na porta do .env', () => {
  const realm = localRealm(reference(), { otp: false, developer, webOrigin: 'http://localhost:31000' });
  const web = realm.clients.find(c => c.clientId === 'devkit-produto-web');
  assert.deepEqual(web.redirectUris, ['http://localhost:31000/auth/callback']);
  assert.deepEqual(web.webOrigins, ['http://localhost:31000']);
  assert.equal(web.secret, '${DEVKIT_PRODUTO_WEB_CLIENT_SECRET}', 'o segredo continua o marcador do import');
  const updated = localWebClient(reference(), { webOrigin: 'http://localhost:31000', secret: 'sintetico' });
  assert.deepEqual([updated.redirectUris, updated.webOrigins, updated.secret], [['http://localhost:31000/auth/callback'], ['http://localhost:31000'], 'sintetico']);
  assert.throws(() => localWebClient(reference(), { webOrigin: 'http://localhost:31000/' }), /Origem do front/);
  assert.throws(() => localRealm(reference(), { otp: false, developer }), /Origem do front/);
});

test('a FRONT_PORT trocada depois do init-local muda a origem do front no realm local, e só ela', () => {
  const realm = localRealm(reference(), { otp: false, developer, webOrigin });
  assert.equal(webOriginOf(realm), webOrigin);
  const moved = withWebOrigin(realm, 'http://localhost:31950');
  const web = moved.clients.find(c => c.clientId === 'devkit-produto-web');
  assert.deepEqual(web.redirectUris, ['http://localhost:31950/auth/callback']);
  assert.deepEqual(web.webOrigins, ['http://localhost:31950']);
  assert.equal(webOriginOf(realm), webOrigin, 'o realm de entrada não muda');
  const others = (r) => JSON.stringify(r.clients.filter(c => c.clientId !== 'devkit-produto-web'));
  assert.equal(others(moved), others(realm));
  assert.deepEqual(moved.users, realm.users);
  assert.throws(() => withWebOrigin(realm, 'localhost:31950'), /Origem do front inválida/);
  assert.throws(() => withWebOrigin({ clients: [] }, 'http://localhost:31950'), /não tem o client/);
});
