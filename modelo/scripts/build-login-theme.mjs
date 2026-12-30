// Gera o tema de login do Keycloak (admin/keycloak-theme) e o deixa em .local/keycloak-providers/,
// que o compose.yaml monta em /opt/keycloak/providers. Com --out <pasta>, grava lá.
// Sem Maven na máquina, o Maven roda numa imagem Docker: o Keycloakify só precisa de um comando `mvn` no PATH.
import { execFileSync, execSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { binEntry, outputDirFrom, providerJarName, themeJarFrom, toolEnvironment } from './lib/login-theme.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const windows = process.platform === 'win32';
const theme = resolve(root, 'admin/keycloak-theme');
const distKeycloak = resolve(theme, 'dist_keycloak');
const output = outputDirFrom(process.argv, root);
const mavenImage = 'maven:3.9.11-eclipse-temurin-21';

// Sem o ambiente de script do pnpm (lib/login-theme.mjs): com ele, o npm que o Keycloakify consulta avisa "Unknown env
// config" para cada configuração do pnpm.
const env = toolEnvironment(process.env);
// No Windows a variável se chama Path: gravar PATH criaria uma segunda, e o processo filho perderia a original.
const pathKey = Object.keys(env).find(key => key.toUpperCase() === 'PATH') ?? 'PATH';
const prependPath = dir => { env[pathKey] = dir + delimiter + (env[pathKey] ?? ''); };
const has = command => { try { execSync(command, { stdio: 'ignore' }); return true; } catch { return false; } };

if (!has('mvn --version')) {
  // O volume guarda as dependências do Maven entre execuções; o diretório de trabalho é o cache de build do Keycloakify.
  const shim = resolve(root, '.local/mvn-docker');
  mkdirSync(shim, { recursive: true });
  if (windows)
    writeFileSync(resolve(shim, 'mvn.cmd'), `@echo off\r\ndocker run --rm -v "%CD%:/build" -v devkit-produto-m2:/root/.m2 -w /build ${mavenImage} mvn %*\r\n`);
  else
    // O contêiner roda como root: antes de sair, devolve ao usuário do host o que o Maven gravou no cache de build, para a
    // execução seguinte conseguir apagar e sobrescrever. O código de saída do mvn é mantido.
    writeFileSync(resolve(shim, 'mvn'), `#!/bin/sh\nexec docker run --rm -e HOST_UID=$(id -u) -e HOST_GID=$(id -g) -v "$PWD:/build" -v devkit-produto-m2:/root/.m2 -w /build ${mavenImage} sh -c 'mvn "$@"; s=$?; chown -R "$HOST_UID:$HOST_GID" /build; exit $s' mvn "$@"\n`, { mode: 0o755 });
  prependPath(shim);
  // Sem isto o Keycloakify passa -Dmaven.repo.local com caminho do host, que não existe dentro do contêiner.
  env.KEYCLOAKIFY_USE_DEFAULT_MAVEN_REPO = 'true';
  console.log(`Maven ausente: o empacotamento roda na imagem ${mavenImage}.`);
}

// O mesmo que o `pnpm build:login` do front (vite build e keycloakify build no pacote do tema), pelo Node direto: o pnpm
// passaria aos dois o ambiente de script dele.
function runThemeTool(pkg, args) {
  const dir = resolve(theme, 'node_modules', pkg);
  if (!existsSync(resolve(dir, 'package.json')))
    throw new Error(`Falta ${pkg} em admin/keycloak-theme/node_modules: rode cd admin && corepack pnpm install --frozen-lockfile.`);
  const entry = binEntry(JSON.parse(readFileSync(resolve(dir, 'package.json'), 'utf8')), pkg);
  execFileSync(process.execPath, [resolve(dir, entry), ...args], { cwd: theme, env, stdio: 'inherit' });
}
runThemeTool('vite', ['build']);
runThemeTool('keycloakify', ['build']);

const jar = themeJarFrom(readdirSync(distKeycloak));
// Legível pelo uid do Keycloak num host Linux: a pasta 0755 e o arquivo 0644.
mkdirSync(output, { recursive: true });
chmodSync(output, 0o755);
const target = resolve(output, providerJarName);
copyFileSync(resolve(distKeycloak, jar), target);
chmodSync(target, 0o644);
console.log(`Tema copiado para ${target}.`);
if (!process.argv.includes('--out'))
  console.log('Recrie o Keycloak para carregar o tema: docker compose up -d --force-recreate keycloak.');
