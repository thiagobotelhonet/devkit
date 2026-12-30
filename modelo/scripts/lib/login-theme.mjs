// Peças puras do scripts/build-login-theme.mjs (tema de login do Keycloak).
import { resolve } from 'node:path';

// O Keycloak 26 carrega o .jar "all other versions"; o de 22 a 25 fica de fora para não haver dois temas com o mesmo nome.
const keycloak26Jar = 'keycloak-theme-for-kc-all-other-versions.jar';

export const providerJarName = 'devkit-produto-login-theme.jar';

export function themeJarFrom(files) {
  if (!files.includes(keycloak26Jar))
    throw new Error(`O Keycloakify terminou sem gerar ${keycloak26Jar} em admin/keycloak-theme/dist_keycloak/.`);
  return keycloak26Jar;
}

// Sem --out, a pasta que o compose.yaml monta em /opt/keycloak/providers.
export function outputDirFrom(argv, root) {
  const index = argv.indexOf('--out');
  if (index === -1) return resolve(root, '.local/keycloak-providers');
  const dir = argv[index + 1];
  if (!dir || dir.startsWith('--')) throw new Error('--out pede a pasta de destino do .jar.');
  return resolve(root, dir);
}

// Configurações de rede do npm que o Keycloakify lê (`npm config get`) e que valem também vindas do ambiente.
const npmNetworkSettings = new Set(['proxy', 'https_proxy', 'http_proxy', 'noproxy', 'no_proxy', 'strict_ssl', 'cafile', 'registry']);

/**
 * O ambiente das ferramentas do tema (Vite, Keycloakify e o Maven), sem o que o pnpm põe num script: as `npm_config_*`
 * das configurações dele (minimum-release-age, overrides, verify-deps-before-run...), `npm_package_*` e
 * `npm_lifecycle_*`. O Keycloakify consulta o `npm config`, e o npm avisa "Unknown env config" para cada uma que não
 * conhece. Ficam as configurações de rede do npm, que valem para quem está atrás de proxy.
 */
export function toolEnvironment(env) {
  return Object.fromEntries(Object.entries(env).filter(([key]) => {
    const match = /^npm_config_(.+)$/i.exec(key);
    if (match) return npmNetworkSettings.has(match[1].toLowerCase().replaceAll('-', '_'));
    return !/^npm_/i.test(key);
  }));
}

/** O arquivo de entrada do comando `name` de um pacote, pelo campo `bin` do package.json dele. */
export function binEntry(manifest, name) {
  const entry = typeof manifest.bin === 'string' ? manifest.bin : manifest.bin?.[name];
  if (!entry) throw new Error(`O pacote ${manifest.name} não tem o comando ${name}.`);
  return entry;
}
