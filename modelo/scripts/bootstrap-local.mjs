// Vínculo local da conta `developer` (perfil Administrator), pelo comando bootstrap-identity da API. Idempotente: num
// ambiente já provisionado (a instalação já tem vínculo), diz isso e sai com 0, sem rodar o comando, que recusaria.
import { spawnSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localAddresses, readLocalPorts, REALM } from './lib/ports.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const keycloak = localAddresses(readLocalPorts()).keycloak;

function fail(message, code = 1) {
  console.error(`ERRO: ${message}`);
  process.exit(code);
}

const compose = ['compose'];

/** Uma consulta no PostgreSQL local, por `docker compose exec`; devolve a saída, ou undefined se falhar. */
function query(database, sql) {
  const result = spawnSync('docker', [...compose, 'exec', '-T', 'postgres', 'psql', '-U', 'postgres', '-d', database,
    '-v', 'ON_ERROR_STOP=1', '-Atc', sql], { cwd: root, encoding: 'utf8' });
  return result.status === 0 ? result.stdout.trim() : undefined;
}

let ready = false;
for (let attempt = 0; attempt < 120; attempt++) {
  try {
    const response = await fetch(keycloak + '/realms/' + REALM + '/.well-known/openid-configuration', { signal: AbortSignal.timeout(2000) });
    if (response.ok) { ready = true; break; }
  } catch {}
  await new Promise(resolve => setTimeout(resolve, 1000));
}
if (!ready) fail('o Keycloak local não ficou pronto em dois minutos. Veja docker compose logs keycloak.');
// Somente fixture local: Keycloak pode gerar outro ID ao importar um realm.
// Produção provisiona o subject verificado via administração do IdP, nunca por e-mail.
const subject = query('identity_provider',
  "SELECT id FROM user_entity WHERE username='developer' AND realm_id=(SELECT id FROM realm WHERE name='devkit-produto')");
if (subject === undefined) fail('não consegui ler o banco do Keycloak local; confira se o PostgreSQL está de pé.');
// O id do Keycloak é um UUID: conferido antes de entrar na consulta abaixo.
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(subject))
  fail('identidade local única não encontrada; aguarde o import do Keycloak e rode de novo.');

// Ambiente já provisionado: o comando só vale numa instalação sem vínculos e recusaria com exceção.
const counts = query('app', `SELECT count(*) FILTER (WHERE "Subject" = '${subject}') || '|' || count(*) FROM "Identity"."Users"`);
if (counts === undefined)
  fail('não consegui ler os vínculos da API: o job migrate terminou? Veja docker compose logs migrate.');
const [developer, total] = counts.split('|').map(Number);
if (total > 0) {
  console.log(developer > 0
    ? 'Ambiente já provisionado: o developer já está vinculado. Nada a fazer.'
    : `Ambiente já provisionado: a instalação já tem ${total} vínculo(s), e o developer não está entre eles. O bootstrap só `
      + 'vale numa instalação sem vínculos e não foi repetido; gerencie as contas pela tela Usuários.');
  process.exit(0);
}

// --no-deps: o migrate já rodou no up e o Keycloak respondeu acima. Sem a flag, o run reavalia as dependências e
// pode recriar o postgres (por exemplo, se o diretório do projeto vier escrito com outra caixa no Windows, o que muda
// o hash da configuração), derrubando as conexões que o Keycloak mantém no pool.
const bootstrap = spawnSync('docker', [...compose, '--profile', 'setup', 'run', '--rm', '--no-deps', 'bootstrap'],
  { cwd: root, env: { ...process.env, DEV_ADMIN_SUBJECT: subject }, stdio: 'inherit' });
if (bootstrap.error) fail(`o docker não executou: ${bootstrap.error.message}`);
if (bootstrap.status !== 0) fail(`o bootstrap terminou com código ${bootstrap.status}; veja a saída acima.`, bootstrap.status ?? 1);
