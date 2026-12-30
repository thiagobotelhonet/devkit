// Portas do ambiente local no host: um bloco de 100 portas por projeto, para dois projetos na mesma máquina não
// disputarem a mesma porta. Cada serviço fica na base do bloco mais um deslocamento fixo, e a base é o único número do
// projeto. O scripts/init-local.mjs escreve as portas no .env da raiz, onde cada um troca a que estiver ocupada na
// máquina dele; quem roda no host (o Compose, os scripts, o front e o Playwright) lê as portas do .env e, sem ele, deste
// bloco. As portas de dentro dos contêineres não mudam.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Mantenha esta linha neste formato: quem cria o projeto grava a base nela.
export const PORT_BASE = 25200;

/** As portas do bloco, na ordem em que o init-local as grava no .env. */
export const LOCAL_PORTS = Object.freeze([
  { name: 'FRONT_PORT', offset: 0, service: 'Front-end e BFF (pnpm dev)' },
  { name: 'FRONT_MOCK_PORT', offset: 1, service: 'Front com a API simulada (pnpm dev:mock)' },
  { name: 'API_PORT', offset: 2, service: 'API e Scalar' },
  { name: 'KEYCLOAK_PORT', offset: 3, service: 'Keycloak' },
  { name: 'POSTGRES_PORT', offset: 4, service: 'PostgreSQL' },
  { name: 'MAILPIT_SMTP_PORT', offset: 5, service: 'Mailpit, SMTP' },
  { name: 'MAILPIT_UI_PORT', offset: 6, service: 'Mailpit, caixa de e-mail' },
  { name: 'LOGIN_THEME_PORT', offset: 20, service: 'Páginas do login simuladas (pnpm dev:login)' },
  { name: 'FRONT_PREVIEW_PORT', offset: 21, service: 'Build do front servido (pnpm preview)' },
]);

export const PORT_NAMES = Object.freeze(LOCAL_PORTS.map((port) => port.name));

/** Realm do Keycloak local: entra no endereço do emissor. */
export const REALM = 'devkit-produto';

/** Raiz do repositório, onde fica o .env. */
export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** As portas padrão do bloco que começa em `base`. */
export function defaultPorts(base = PORT_BASE) {
  return Object.fromEntries(LOCAL_PORTS.map(({ name, offset }) => [name, base + offset]));
}

/** Lê um .env: uma `CHAVE=valor` por linha, sem linha vazia nem comentário (#); a última definição vale. */
export function parseEnv(text) {
  return Object.fromEntries(text.split(/\r?\n/).filter((line) => line && !line.startsWith('#') && line.includes('='))
    .map((line) => { const i = line.indexOf('='); return [line.slice(0, i).trim(), line.slice(i + 1)]; }));
}

/**
 * As portas que valem: a do ambiente do processo, como no Compose (que dá preferência ao shell), a do .env e, sem
 * nenhuma das duas, a do bloco. Porta que não é número de 1024 a 65535, ou repetida, para com erro.
 */
export function portsFrom(fileEnv = {}, env = process.env, base = PORT_BASE) {
  const defaults = defaultPorts(base);
  const ports = {};
  for (const name of PORT_NAMES) {
    const raw = String(env[name] || fileEnv[name] || defaults[name]).trim();
    const port = Number(raw);
    if (!/^\d+$/.test(raw) || port < 1024 || port > 65535)
      throw new Error(`${name}=${raw}: a porta precisa ser um número de 1024 a 65535 (no .env da raiz).`);
    const taken = Object.keys(ports).find((other) => ports[other] === port);
    if (taken) throw new Error(`${taken} e ${name} estão na mesma porta (${port}): troque uma delas no .env da raiz.`);
    ports[name] = port;
  }
  return ports;
}

/**
 * As portas em que a variável do shell difere do .env. Os nomes são genéricos (API_PORT, POSTGRES_PORT): uma variável
 * esquecida no shell, de outro projeto, muda a porta deste sem ninguém ver, no Compose e nos scripts.
 */
export function shellOverrides(fileEnv = {}, env = process.env) {
  return PORT_NAMES.filter((name) => env[name] && fileEnv[name] !== undefined && String(env[name]).trim() !== String(fileEnv[name]).trim())
    .map((name) => ({ name, shell: String(env[name]).trim(), file: String(fileEnv[name]).trim() }));
}

const warned = new Set();

/** As portas do ambiente local, a partir do .env (o da raiz, se outro não for dado). Avisa quando o shell vale mais. */
export function readLocalPorts({ envFile = resolve(repoRoot, '.env'), env = process.env, warn = (text) => process.stderr.write(text) } = {}) {
  const fileEnv = existsSync(envFile) ? parseEnv(readFileSync(envFile, 'utf8')) : {};
  for (const { name, shell, file } of shellOverrides(fileEnv, env)) {
    if (warned.has(name)) continue;
    warned.add(name);
    warn(`aviso: ${name}=${shell} no shell vale mais que o ${name}=${file} do .env, como no Compose. Se não foi de propósito, tire a variável do shell.\n`);
  }
  return portsFrom(fileEnv, env);
}

/** O bloco de portas do .env, com o comentário que diz de onde ele vem. */
export function portsEnvText(ports, names = PORT_NAMES) {
  return `# Portas do ambiente local no host (scripts/lib/ports.mjs: base do bloco + deslocamento). Troque a que estiver
# ocupada na sua máquina antes de subir o ambiente; a do Keycloak entra no emissor dos tokens.
${names.map((name) => `${name}=${ports[name]}`).join('\n')}
`;
}

/** Endereços do ambiente local que o navegador e os scripts do host usam. */
export function localAddresses(ports) {
  return {
    /** Origem do front: a única que o client do realm e o CORS da API aceitam. */
    front: `http://localhost:${ports.FRONT_PORT}`,
    /** Emissor dos tokens: o navegador resolve identity.localhost para o loopback. */
    issuer: `http://identity.localhost:${ports.KEYCLOAK_PORT}/realms/${REALM}`,
    /** Onde quem roda no host alcança o Keycloak sem resolver identity.localhost (o Node no Windows não resolve). */
    keycloak: `http://127.0.0.1:${ports.KEYCLOAK_PORT}`,
    api: `http://127.0.0.1:${ports.API_PORT}`,
    mailpit: `http://127.0.0.1:${ports.MAILPIT_UI_PORT}`,
  };
}

/** Os endereços do admin/.env que dependem das portas: o init-local os preenche. */
export function webEnvValues(ports) {
  const addresses = localAddresses(ports);
  return {
    KEYCLOAK_ISSUER: addresses.issuer,
    KEYCLOAK_NETWORK_URL: addresses.keycloak,
    APP_ORIGIN: addresses.front,
    API_URL: addresses.api,
  };
}
