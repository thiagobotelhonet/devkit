// Só desenvolvimento. O Keycloak importa o realm uma vez, na criação: num ambiente provisionado antes do BFF
// (DB-WEB-02), ou antes de a porta do front mudar no .env, o client devkit-produto-web
// continua com o retorno antigo. Este script o deixa como infra/keycloak/realm.json descreve, com o segredo do .env e a
// origem do front na porta do .env (scripts/lib/ports.mjs), pelo kcadm do próprio contêiner. Pode rodar mais de uma vez.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localWebClient } from './lib/keycloak-realm.mjs';
import { localAddresses, parseEnv, readLocalPorts } from './lib/ports.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const env = parseEnv(readFileSync(resolve(root, '.env'), 'utf8'));
if (!env.DEVKIT_PRODUTO_WEB_CLIENT_SECRET) throw new Error('DEVKIT_PRODUTO_WEB_CLIENT_SECRET ausente no .env: rode node scripts/init-local.mjs.');
const webOrigin = localAddresses(readLocalPorts()).front;
const client = localWebClient(JSON.parse(readFileSync(resolve(root, 'infra/keycloak/realm.json'), 'utf8')),
  { webOrigin, secret: env.DEVKIT_PRODUTO_WEB_CLIENT_SECRET });
// A senha do administrador vem do ambiente do próprio contêiner, e o client com o segredo, pela entrada padrão:
// nenhum dos dois aparece na linha de comando. O kcadm fala com o Keycloak dentro do contêiner, na porta de dentro.
function keycloak(script, input) {
  return execFileSync('docker', ['compose', 'exec', '-T', 'keycloak', 'bash', '-c', script],
    { cwd: root, encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] });
}
const login = '/opt/keycloak/bin/kcadm.sh config credentials --server http://localhost:8080 --realm master '
  + '--user bootstrap-admin --password "$KC_BOOTSTRAP_ADMIN_PASSWORD" >/dev/null';
const [current] = JSON.parse(keycloak(login + ' && /opt/keycloak/bin/kcadm.sh get clients -r devkit-produto -q clientId=devkit-produto-web --fields id'));
if (!current?.id || !/^[0-9a-f-]{36}$/.test(current.id)) throw new Error('Client devkit-produto-web não encontrado no realm devkit-produto.');
keycloak(login + ' && /opt/keycloak/bin/kcadm.sh update clients/' + current.id + ' -r devkit-produto -f -', JSON.stringify(client));
console.log(`Client devkit-produto-web atualizado: confidencial, retorno em ${webOrigin}/auth/callback e segredo do .env.`);
