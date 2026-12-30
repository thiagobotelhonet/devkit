// Contêineres do ambiente local que pararam com erro. Um job (migrate, bootstrap) ou serviço que saiu com código
// diferente de 0 não fica pronto nunca: o scripts/wait-local.mjs mostra o log dele em vez de esperar o prazo inteiro.
import { spawnSync } from 'node:child_process';

/** O formato do `docker ps` que `failedFrom` lê: nome, serviço do Compose e situação, separados por tabulação. */
export const PS_FORMAT = '{{.Names}}\t{{.Label "com.docker.compose.service"}}\t{{.Status}}';

/** Das linhas do `docker ps -a` no formato acima, os contêineres que saíram com código diferente de 0. */
export function failedFrom(text) {
  return text.split(/\r?\n/).filter(Boolean).map((line) => line.split('\t'))
    .filter(([, , status]) => /^Exited \((?!0\))\d+\)/.test(status ?? ''))
    .map(([name, service, status]) => ({ name, service, status }));
}

/** Os contêineres do projeto Compose que pararam com erro; sem o Docker, nenhum. */
export function failedContainers(project) {
  const r = spawnSync('docker', ['ps', '-a', '--filter', `label=com.docker.compose.project=${project}`, '--format', PS_FORMAT], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 15000, windowsHide: true,
  });
  return r.status === 0 ? failedFrom(r.stdout) : [];
}

/** O fim do log de um contêiner (saída e erro), para mostrar por que ele parou. */
export function logTail(name, lines = 30) {
  const r = spawnSync('docker', ['logs', '--tail', String(lines), name], { encoding: 'utf8', timeout: 15000, windowsHide: true });
  return `${r.stdout ?? ''}${r.stderr ?? ''}`.trim();
}
