// SessionStart: liga os hooks do git neste clone e diz onde a entrega parou, para uma sessão nova continuar dali.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { contar, lerEntrada, raizDe } from './entrada.mjs';
import { git } from '../scripts/lib/projeto.mjs';

const entrada = (await lerEntrada()) ?? {};
const raiz = raizDe(entrada);
if (raiz) {
  const partes = [];
  const atual = git(raiz, ['config', '--get', 'core.hooksPath']);
  if (atual === null && git(raiz, ['rev-parse', '--git-dir']) !== null) git(raiz, ['config', '--local', 'core.hooksPath', '.devkit/git-hooks']);
  else if (atual !== null && !atual.endsWith('.devkit/git-hooks')) partes.push(`Atenção: o git usa os hooks de ${atual}, e a trava do commit do devkit não roda neste clone.`);
  try {
    const e = JSON.parse(execFileSync(process.execPath, [join(raiz, '.devkit/scripts/entrega.mjs'), 'estado'], { cwd: raiz, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
    if (e.entrega) partes.push(`Entrega em andamento: ${e.titulo ?? e.entrega}${e.tarefas ? ` (${e.tarefas})` : ''}. Próximo: ${e.proximo}${e.ondeParei ? `\nOnde parei:\n${e.ondeParei}` : ''}`);
    if (e.pedidoAberto) partes.push(`Pedido à espera do ok da pessoa: ${e.pedidoAberto}.`);
  } catch {
    // Sem estado, a sessão começa normalmente.
  }
  if (partes.length) contar('SessionStart', `devkit: ${partes.join('\n')}`);
}
