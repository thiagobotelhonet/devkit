// Instala o devkit num projeto temporário com as regras da prova e chama o cérebro de verdade, pelo Claude Code.
// Usa a assinatura de quem roda. Compare a resposta com o gabarito.md. Uso: node provas/cerebro/rodar.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { instalar } from '../../src/instalar.mjs';

const raiz = mkdtempSync(join(tmpdir(), 'devkit-cerebro-'));
try {
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: raiz });
  instalar(raiz, { produto: 'Clínica' });
  cpSync(join(import.meta.dirname, 'docs'), join(raiz, 'docs'), { recursive: true });
  const checar = spawnSync(process.execPath, ['.devkit/scripts/mapa.mjs', 'checar'], { cwd: raiz, encoding: 'utf8' });
  if (checar.status !== 0) throw new Error(`As regras da prova não passam no checar: ${checar.stdout}${checar.stderr}`);
  const pedido = 'Faça só o passo 4 da /devkit-regras até receber o relatório: rode mapa.mjs vizinhas com RN-CAN-01 RN-CAN-02 RN-CAN-03 RN-CAN-04 RN-CAN-05 (documento docs/regras/cancelamento.md) e chame o subagente devkit-cerebro. Não trate os achados e não mude arquivo. Responda só com o relatório do subagente, palavra por palavra.';
  const inicio = Date.now();
  const r = spawnSync('claude', ['-p', pedido, '--output-format', 'json', '--allowedTools', 'Bash(node .devkit/scripts/mapa.mjs:*)', 'Read', 'Grep', 'Glob', 'Agent', 'Skill'], { cwd: raiz, encoding: 'utf8', timeout: 600_000, stdio: ['ignore', 'pipe', 'inherit'] });
  if (r.status !== 0) throw new Error(`O Claude Code saiu com ${r.status}: ${r.stdout}`);
  const saida = JSON.parse(r.stdout);
  process.stdout.write(`${saida.result}\n\n${Math.round((Date.now() - inicio) / 1000)} s, ${saida.num_turns} voltas\n`);
} finally {
  rmSync(raiz, { recursive: true, force: true });
}
