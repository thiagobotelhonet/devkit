import { mkdirSync, existsSync, writeFileSync, readFileSync, appendFileSync, chmodSync } from 'node:fs';
import { randomBytes, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { localRealm, webOriginOf, withWebOrigin } from './lib/keycloak-realm.mjs';
import { LOCAL_PORTS, PORT_NAMES, localAddresses, parseEnv, portsEnvText, portsFrom, readLocalPorts, webEnvValues } from './lib/ports.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// --otp: exige no login o código de 6 dígitos, como em produção; sem ele, o ambiente local não pede (RN-AUT-09).
const otp = process.argv.includes('--otp');
const target = resolve(root, '.local');
const envPath = resolve(root, '.env');
const webEnvPath = resolve(root, 'admin/.env');
const secret = () => randomBytes(24).toString('hex');
const readEnv = path => parseEnv(readFileSync(path, 'utf8'));
// Valor de uma chave do .env do front; undefined quando a linha não existe.
const webValue = (text, key) => new RegExp(`^${key}=(.*?)\\r?$`, 'm').exec(text)?.[1];
// O .env do front leva o segredo do client do BFF (DB-WEB-02) e os endereços do
// Keycloak, da API e do próprio front, nas portas do .env da raiz. Só é criado se faltar e nunca sobrescreve valor: um
// endereço que falta ou está vazio é preenchido; um que não bate com as portas é avisado.
function writeWebEnv(clientSecret, ports) {
  const addresses = webEnvValues(ports);
  const fill = text => Object.entries({ ...addresses, KEYCLOAK_CLIENT_SECRET: clientSecret })
    .reduce((current, [key, value]) => current.replace(new RegExp(`^${key}=\\r?$`, 'm'), `${key}=${value}`), text);
  const example = readFileSync(resolve(root, 'admin/.env.example'), 'utf8');
  if (!existsSync(webEnvPath)) {
    writeFileSync(webEnvPath, fill(example), { flag: 'wx', mode: 0o600 });
    return;
  }
  const current = readFileSync(webEnvPath, 'utf8');
  if (!/^KEYCLOAK_CLIENT_SECRET=./m.test(current)) {
    // admin/.env de antes do BFF: acrescenta o bloco do exemplo ao fim, sem apagar nada. Na leitura, a última definição de
    // cada variável vale, então o VITE_API_URL passa a ser o do proxy.
    appendFileSync(webEnvPath, (current.endsWith('\n') ? '\n' : '\n\n') + '# Acrescentado por scripts/init-local.mjs para o BFF.\n' + fill(example));
    console.log('admin/.env completado com as variáveis do BFF.');
    return;
  }
  let next = fill(current);
  const missing = Object.keys(addresses).filter(key => webValue(next, key) === undefined);
  if (missing.length)
    next += (next.endsWith('\n') ? '' : '\n') + missing.map(key => `${key}=${addresses[key]}`).join('\n') + '\n';
  if (next !== current) {
    writeFileSync(webEnvPath, next);
    console.log('admin/.env completado com os endereços das portas do .env.');
  }
  for (const [key, value] of Object.entries(addresses))
    if (webValue(next, key) !== value)
      console.warn(`AVISO: admin/.env tem ${key}=${webValue(next, key)}, e as portas do .env dão ${value}. Ajuste o admin/.env se a diferença não for de propósito.`);
}
// Os endereços locais, sem nenhum segredo: o que abrir no navegador depois de subir o ambiente.
function printAddresses(ports) {
  const addresses = localAddresses(ports);
  console.log(`Portas do ambiente local (.env): ${LOCAL_PORTS.map(({ name }) => `${name}=${ports[name]}`).join(', ')}.`);
  console.log(`Front ${addresses.front}, API http://localhost:${ports.API_PORT}/scalar, Keycloak http://identity.localhost:${ports.KEYCLOAK_PORT}, `
    + `Mailpit http://localhost:${ports.MAILPIT_UI_PORT}.`);
}
mkdirSync(target, { recursive: true, mode: 0o700 });
// Pasta do tema de login que o compose monta em /opt/keycloak/providers (scripts/build-login-theme.mjs grava o .jar nela).
// 0o755: o Keycloak roda com outro uid e precisa ler o .jar num host Linux.
mkdirSync(resolve(target, 'keycloak-providers'), { recursive: true, mode: 0o755 });
// Ambiente já provisionado: só completa o que versões novas pedem, sem tocar no que existe.
if (existsSync(envPath)) {
  let env = readEnv(envPath);
  const append = text => {
    const current = readFileSync(envPath, 'utf8');
    appendFileSync(envPath, (current.endsWith('\n') ? '' : '\n') + text);
    env = readEnv(envPath);
  };
  if (!env.DEVKIT_PRODUTO_WEB_CLIENT_SECRET) {
    append('DEVKIT_PRODUTO_WEB_CLIENT_SECRET=' + secret() + '\n');
    console.log('DEVKIT_PRODUTO_WEB_CLIENT_SECRET acrescentado ao .env. O Keycloak já importou o realm: rode node scripts/update-local-web-client.mjs.');
  }
  const missingPorts = PORT_NAMES.filter(name => !env[name]);
  if (missingPorts.length) {
    append(portsEnvText(portsFrom(env), missingPorts));
    console.log(`Portas acrescentadas ao .env: ${missingPorts.join(', ')}. Um ambiente que já subiu com outras portas muda de endereço; `
      + 'com o Keycloak em outra porta, muda também o emissor dos tokens (README.md).');
  }
  const ports = readLocalPorts({ envFile: envPath });
  // A FRONT_PORT do .env mudou depois da criação: o realm local leva a origem nova, senão o login de um Keycloak ainda
  // não importado recusa o retorno (redirect_uri inválido). O arquivo é só leitura (0o444); volta a ser depois.
  const realmPath = resolve(target, 'realm-local.json');
  if (existsSync(realmPath)) {
    const local = JSON.parse(readFileSync(realmPath, 'utf8'));
    const from = webOriginOf(local);
    const to = localAddresses(ports).front;
    if (from && from !== to) {
      chmodSync(realmPath, 0o600);
      writeFileSync(realmPath, JSON.stringify(withWebOrigin(local, to), null, 2));
      chmodSync(realmPath, 0o444);
      console.log(`.local/realm-local.json: a origem do front passou de ${from} para ${to} (FRONT_PORT do .env). `
        + 'Se o Keycloak já importou o realm (o ambiente já subiu), rode também node scripts/update-local-web-client.mjs.');
    }
  }
  writeWebEnv(env.DEVKIT_PRODUTO_WEB_CLIENT_SECRET, ports);
  printAddresses(ports);
  console.log('.env já existia; nada foi sobrescrito.');
  process.exit(0);
}
// As portas do bloco do projeto (scripts/lib/ports.mjs); uma variável de mesmo nome no ambiente vale mais, para escolher
// uma porta já na criação.
const ports = portsFrom();
const values = {
  COMPOSE_PROJECT_NAME: 'devkit-produto-local',
  POSTGRES_PASSWORD: secret(), MIGRATOR_PASSWORD: secret(), RUNTIME_PASSWORD: secret(),
  IDENTITY_DB_PASSWORD: secret(), KEYCLOAK_ADMIN_PASSWORD: secret(),
  DEV_ADMIN_PASSWORD: secret(), DEV_ADMIN_SUBJECT: randomUUID(), DEVKIT_PRODUTO_WEB_CLIENT_SECRET: secret(),
  // Segredo do código da conta developer, só com --otp: quem testa gera o código com ele.
  ...(otp ? { DEV_ADMIN_TOTP_SECRET: [...randomBytes(20)].map(b => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[b % 32]).join('') } : {})
};
const env = Object.entries(values).map(([key, value]) => key + '=' + value).join('\n') + '\n' + portsEnvText(ports);
writeFileSync(envPath, env, { flag: 'wx', mode: 0o600 });
function output(name, value) { writeFileSync(resolve(target, name), value, { flag: 'wx', mode: 0o444 }); }
// GSS Encryption Mode=Disable: sem ele, o Npgsql tenta a criptografia GSS (Kerberos) ao abrir conexão, e a imagem da
// API, que não traz a libgssapi_krb5, imprime "Cannot load library libgssapi_krb5.so.2". O banco local não usa Kerberos.
const connection = (user, password) => 'Host=postgres;Database=app;Username=' + user + ';Password=' + password
  + ';Include Error Detail=false;GSS Encryption Mode=Disable';
output('runtime-db', connection('api_runtime', values.RUNTIME_PASSWORD));
output('migrator-db', connection('api_migrator', values.MIGRATOR_PASSWORD));
// Realm local a partir do de referência (scripts/lib/keycloak-realm.mjs): sem verificação de e-mail, com o retorno do login
// na porta do front e, sem --otp, sem o código no login nem o cadastro obrigatório dele (nota da RN-AUT-09).
const realm = localRealm(JSON.parse(readFileSync(resolve(root, 'infra/keycloak/realm.json'), 'utf8')), {
  otp, webOrigin: localAddresses(ports).front,
  developer: { id: values.DEV_ADMIN_SUBJECT, password: values.DEV_ADMIN_PASSWORD, totpSecret: values.DEV_ADMIN_TOTP_SECRET }
});
output('realm-local.json', JSON.stringify(realm, null, 2));
writeWebEnv(values.DEVKIT_PRODUTO_WEB_CLIENT_SECRET, ports);
printAddresses(ports);
console.log('Ambiente local criado. Credenciais em .env e admin/.env (0600); não versionar. Conta: developer@example.test'
  + (otp ? ', com o código de 6 dígitos do DEV_ADMIN_TOTP_SECRET.' : '.')
  + '');
