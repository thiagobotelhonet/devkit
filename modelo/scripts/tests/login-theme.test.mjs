import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { binEntry, outputDirFrom, providerJarName, themeJarFrom, toolEnvironment } from '../lib/login-theme.mjs';

// Peças puras do scripts/build-login-theme.mjs. O Keycloak 26 carrega só o .jar "all other versions":
// copiar também o de 22 a 25 deixaria dois temas com o mesmo nome em /opt/keycloak/providers.

test('escolhe só o .jar do Keycloak 26', () => {
  const files = ['keycloak-theme-for-kc-22-to-25.jar', 'keycloak-theme-for-kc-all-other-versions.jar', 'notas.txt'];
  assert.equal(themeJarFrom(files), 'keycloak-theme-for-kc-all-other-versions.jar');
});

test('sem o .jar do Keycloak 26, o erro diz o que faltou', () => {
  assert.throws(() => themeJarFrom(['keycloak-theme-for-kc-22-to-25.jar']), /keycloak-theme-for-kc-all-other-versions\.jar/);
  assert.throws(() => themeJarFrom([]), /keycloak-theme-for-kc-all-other-versions\.jar/);
});

test('sem --out, o .jar vai para a pasta que o compose.yaml monta', () => {
  const root = resolve('/repo');
  assert.equal(outputDirFrom(['node', 'build-login-theme.mjs'], root), resolve(root, '.local/keycloak-providers'));
});

test('com --out, o .jar vai para a pasta pedida, sem tocar a do ambiente local', () => {
  const root = resolve('/repo');
  assert.equal(outputDirFrom(['node', 'build-login-theme.mjs', '--out', 'artifacts/ci/theme'], root), resolve(root, 'artifacts/ci/theme'));
});

test('--out sem pasta é erro', () => {
  assert.throws(() => outputDirFrom(['node', 'build-login-theme.mjs', '--out'], resolve('/repo')), /--out/);
});

test('o .jar copiado tem o nome do tema do Devkit Produto', () => {
  assert.equal(providerJarName, 'devkit-produto-login-theme.jar');
});

test('as ferramentas do tema não recebem o ambiente de script do pnpm, só as configurações de rede do npm', () => {
  const env = toolEnvironment({
    Path: 'C:\bin', HOME: '/home/dev',
    npm_config_minimum_release_age: '1440', npm_config_overrides: '{}', npm_config_verify_deps_before_run: 'false',
    npm_config__jsr_registry: 'https://npm.jsr.io/', npm_config_user_agent: 'pnpm/10', npm_package_name: 'web',
    npm_lifecycle_event: 'build:login', npm_command: 'run-script',
    npm_config_https_proxy: 'http://proxy:3128', NPM_CONFIG_STRICT_SSL: 'false', npm_config_registry: 'https://registry.npmjs.org/',
  });
  assert.deepEqual(Object.keys(env).sort(), ['HOME', 'NPM_CONFIG_STRICT_SSL', 'Path', 'npm_config_https_proxy', 'npm_config_registry'].sort());
});

test('acha a entrada do comando pelo campo bin do pacote', () => {
  assert.equal(binEntry({ name: 'vite', bin: { vite: 'bin/vite.js' } }, 'vite'), 'bin/vite.js');
  assert.equal(binEntry({ name: 'keycloakify', bin: './bin/main.js' }, 'keycloakify'), './bin/main.js');
  assert.throws(() => binEntry({ name: 'react' }, 'react'), /react/);
});
