import { readFileSync } from 'node:fs';
import { randomBytes, createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localAddresses, parseEnv, readLocalPorts } from './lib/ports.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const env = parseEnv(readFileSync(resolve(root, '.env'), 'utf8'));
// Os endereços do ambiente local, nas portas do .env (scripts/lib/ports.mjs).
const local = localAddresses(readLocalPorts());
const issuer = local.issuer;
const webOrigin = local.front;
const redirectUri = webOrigin + '/auth/callback';
// --web também percorre o BFF do front (DB-WEB-02), que precisa estar rodando na porta do front (pnpm dev).
const throughWeb = process.argv.includes('--web');
function check(value, message) { if (!value) throw new Error(message); }
check(env.DEVKIT_PRODUTO_WEB_CLIENT_SECRET, 'DEVKIT_PRODUTO_WEB_CLIENT_SECRET ausente no .env: rode node scripts/init-local.mjs.');
const clientAuth = 'Basic ' + Buffer.from('devkit-produto-web:' + env.DEVKIT_PRODUTO_WEB_CLIENT_SECRET).toString('base64');
const cookies = new Map();
function remember(response) {
  for (const cookie of response.headers.getSetCookie()) {
    const pair = cookie.split(';')[0], i = pair.indexOf('=');
    if (/max-age=0/i.test(cookie)) cookies.delete(pair.slice(0,i)); else cookies.set(pair.slice(0,i), pair.slice(i+1));
  }
  return response;
}
const cookieHeader = () => [...cookies].map(([k,v]) => k + '=' + v).join('; ');
async function identityFetch(uri, options = {}) {
  const url = new URL(uri);
  if (url.origin !== new URL(issuer).origin) throw new Error('Redirecionamento de identidade fora do ambiente local.');
  const host = url.host;
  url.host = new URL(local.keycloak).host;
  return remember(await fetch(url, { signal: AbortSignal.timeout(10000), ...options, redirect: 'manual',
    headers: { host, cookie: cookieHeader(), ...options.headers } }));
}
async function webFetch(path, options = {}) {
  return remember(await fetch(webOrigin + path, { signal: AbortSignal.timeout(15000), ...options, redirect: 'manual',
    headers: { cookie: cookieHeader(), ...options.headers } }));
}
async function signInAt(authorizationUrl) {
  const page = await identityFetch(authorizationUrl);
  // Com a sessão do Keycloak ainda aberta, ele volta direto, sem formulário.
  if (page.status === 302) return new URL(page.headers.get('location'));
  const html = await page.text();
  // O tema do Devkit Produto (admin/keycloak-theme) desenha o formulário no navegador: o endereço de envio vem do kcContext que o
  // Keycloak embute na página. Sem o tema montado, a página padrão do Keycloak traz o formulário no HTML.
  const themed = html.match(/"loginAction":\s*"([^"]+)"/)?.[1];
  const fallback = html.match(/<form[^>]*action="([^"]+)"/i)?.[1]?.replaceAll('&amp;', '&');
  if (!themed && fallback) console.warn('Aviso: o Keycloak não está com o tema do Devkit Produto; rode node scripts/build-login-theme.mjs e recrie o Keycloak.');
  const action = themed ?? fallback;
  check(page.status === 200 && action, 'Página de login não recebida; verifique o Keycloak.');
  // O e-mail e a senha vão juntos, como no envio da etapa da senha do tema (RN-AUT-04). O local não pede o código.
  const login = await identityFetch(action, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ username: 'developer@example.test', password: env.DEV_ADMIN_PASSWORD, credentialId: '' }) });
  return new URL(login.headers.get('location') || issuer);
}

// 1. O client do BFF direto no Keycloak: código com PKCE e segredo, como o servidor do front faz.
const verifier = randomBytes(48).toString('base64url');
const challenge = createHash('sha256').update(verifier).digest('base64url');
const state = randomBytes(24).toString('base64url');
const authorization = new URL(issuer + '/protocol/openid-connect/auth');
authorization.search = new URLSearchParams({
  client_id: 'devkit-produto-web', response_type: 'code', redirect_uri: redirectUri, scope: 'openid profile email',
  state, nonce: randomBytes(24).toString('base64url'), code_challenge: challenge, code_challenge_method: 'S256'
}).toString();
const callback = await signInAt(authorization);
check(callback.origin + callback.pathname === redirectUri, 'Login não completou o fluxo de código.');
check(callback.searchParams.get('state') === state, 'State incorreto.');
check(callback.searchParams.get('iss') === issuer, 'Issuer de autorização incorreto.');
const tokenBody = { grant_type: 'authorization_code', redirect_uri: redirectUri, code: callback.searchParams.get('code'), code_verifier: verifier };
const withoutSecret = await identityFetch(issuer + '/protocol/openid-connect/token', {
  method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ ...tokenBody, client_id: 'devkit-produto-web' })
});
check(!withoutSecret.ok, 'O client do BFF deveria ser confidencial: o Keycloak trocou o código sem o segredo.');
// O código recusado acima não é consumido pelo Keycloak (falha de autenticação do client), mas um novo login evita depender disso.
const verifier2 = randomBytes(48).toString('base64url');
authorization.searchParams.set('code_challenge', createHash('sha256').update(verifier2).digest('base64url'));
const callback2 = await signInAt(authorization);
const tokenResponse = await identityFetch(issuer + '/protocol/openid-connect/token', {
  method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: clientAuth },
  body: new URLSearchParams({ ...tokenBody, code: callback2.searchParams.get('code'), code_verifier: verifier2 })
});
check(tokenResponse.ok, 'Troca de código por token falhou.');
const tokens = await tokenResponse.json();
const headers = { authorization: 'Bearer ' + tokens.access_token };
const me = await fetch(local.api + '/api/v1/identity/users/me',
  { headers, signal: AbortSignal.timeout(10000) });
check(me.ok, 'API rejeitou o access token real do Keycloak: ' + me.status);
const profile = await me.json();
check(profile.roles.includes('Administrator'), 'Perfil do client não foi mapeado.');
const outbox = await fetch(local.api + '/api/v1/operations/outbox', { headers, signal: AbortSignal.timeout(10000) });
check(outbox.ok, 'Operação administrativa negada.');
const passwordGrant = await identityFetch(issuer + '/protocol/openid-connect/token', {
  method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: clientAuth },
  body: new URLSearchParams({ grant_type: 'password', username: 'developer', password: env.DEV_ADMIN_PASSWORD })
});
check(!passwordGrant.ok, 'Password grant deveria estar desabilitado.');
const logout = await identityFetch(issuer + '/protocol/openid-connect/logout', {
  method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: clientAuth },
  body: new URLSearchParams({ refresh_token: tokens.refresh_token })
});
check(logout.ok, 'Logout do provedor falhou.');
cookies.clear();

// 2. O mesmo caminho pelo BFF: o navegador só recebe o cookie da sessão, e a API é alcançada pelo proxy do front.
if (throughWeb) {
  const start = await webFetch('/auth/login?returnTo=%2Fusuarios');
  check(start.status === 302, 'O BFF não começou o login: ' + start.status);
  const bffCallback = await signInAt(start.headers.get('location'));
  check(bffCallback.origin + bffCallback.pathname === redirectUri, 'O Keycloak não voltou ao BFF.');
  const back = await webFetch(bffCallback.pathname + bffCallback.search);
  check(back.status === 302 && back.headers.get('location') === webOrigin + '/usuarios', 'O BFF não concluiu o login.');
  const sessionCookie = back.headers.getSetCookie().find(c => c.startsWith('devkit-produto-session='));
  check(sessionCookie && /HttpOnly/i.test(sessionCookie) && /SameSite=Strict/i.test(sessionCookie), 'Cookie de sessão sem HttpOnly ou SameSite=Strict.');
  check(!back.headers.getSetCookie().some(c => /token/i.test(c)), 'Token em cookie do navegador.');
  const proxied = await webFetch('/api/v1/identity/users/me');
  check(proxied.ok && (await proxied.json()).roles.includes('Administrator'), 'O proxy do BFF não chegou à API: ' + proxied.status);
  const forged = await webFetch('/auth/logout', { method: 'POST', headers: { origin: 'http://outro.example' } });
  check(forged.status === 403, 'Saída de outra origem deveria ser recusada.');
  // A saída encerra a sessão do Keycloak pelo servidor, antes de apagar a do Devkit Produto (RN-AUT-25, RN-AUT-29).
  const signOut = await webFetch('/auth/logout', { method: 'POST', headers: { origin: webOrigin, accept: 'application/json' } });
  check(signOut.status === 204, 'O BFF não encerrou a sessão: ' + signOut.status);
  const after = await webFetch('/api/v1/identity/users/me');
  check(after.status === 401 && after.headers.get('x-login-required') === 'true', 'Depois da saída, o proxy deveria pedir o login.');
  // Com os cookies do Keycloak deste "navegador", o login seguinte mostra o formulário: a sessão de lá acabou.
  const again = await webFetch('/auth/login');
  check(again.status === 302, 'O BFF não começou o novo login: ' + again.status);
  const form = await identityFetch(again.headers.get('location'));
  check(form.status === 200, 'Depois da saída, o Keycloak entrou sem pedir a senha: a sessão dele continuou.');
}
console.log('PASS: Authorization Code + PKCE com client confidencial, audience, perfis do client, vínculo local, API protegida, '
  + 'password grant desabilitado e logout' + (throughWeb ? ', e o mesmo pelo BFF do front (cookie HttpOnly, proxy e saída pelo servidor, que encerra a sessão do Keycloak).' : '.'));
// Tokens e senhas permanecem em memória e nunca são impressos nem persistidos.
