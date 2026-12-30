// Espera o ambiente local ficar pronto, nas portas do .env (scripts/lib/ports.mjs).
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { failedContainers, logTail } from './lib/compose-status.mjs';
import { localAddresses, parseEnv, readLocalPorts, REALM, repoRoot } from './lib/ports.mjs';
const ports = readLocalPorts();
const at = localAddresses(ports);
const endpoints = [
  at.api + '/health/ready',
  at.keycloak + '/realms/' + REALM + '/.well-known/openid-configuration'
];
// O projeto Compose, como o compose o escolhe: o do shell, o do .env ou o padrão do compose.yaml.
const envFile = resolve(repoRoot, '.env');
const project = process.env.COMPOSE_PROJECT_NAME
  || (existsSync(envFile) ? parseEnv(readFileSync(envFile, 'utf8')).COMPOSE_PROJECT_NAME : undefined) || 'devkit-produto-local';
const deadline = Date.now() + 180000;
for (let round = 0; Date.now() < deadline; round++) {
  // A cada cinco voltas, um job (migrate, bootstrap) ou serviço que parou com erro encerra a espera, com o fim do log.
  const failed = round % 5 === 0 ? failedContainers(project) : [];
  if (failed.length) {
    for (const { name, service, status } of failed)
      console.error(`FALHOU: o serviço ${service} (${name}) parou: ${status}. Fim do log:\n${logTail(name)}\n`);
    console.error('O ambiente local não vai ficar pronto. Corrija o motivo acima; o log inteiro sai com docker logs <contêiner>.');
    process.exit(1);
  }
  const checks = await Promise.all(endpoints.map(async url => {
    try { return (await fetch(url, { signal: AbortSignal.timeout(2000) })).ok; }
    catch { return false; }
  }));
  if (checks.every(Boolean)) {
    console.log('PASS: API e Keycloak prontos.');
    process.exit(0);
  }
  await new Promise(resolve => setTimeout(resolve, 1000));
}
throw new Error('O ambiente local não ficou pronto em três minutos.');
