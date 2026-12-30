// As travas do devkit. A do código: sem plano e tarefas aprovados pela pessoa, o código não muda. A da PR: sem o ok da
// pessoa para este commit, a PR não abre. A do segredo: senha, chave e token não entram no git. Os hooks do Claude Code e o
// hook do git usam as mesmas funções.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { aprovada, impressaoDe, lerLivro } from './aprovacoes.mjs';
import { ehCodigo, entregaAtual, medir } from './entrega.mjs';
import { CAMINHOS, git } from './projeto.mjs';
import { lerRegras } from './regras.mjs';
import { MARCA, segredosNoCommit } from './segredos.mjs';

export function podeCodar(raiz, config) {
  const entrega = entregaAtual(raiz);
  if (!entrega.tipo) {
    const passo = 'Crie a entrega pela /devkit-plano ou, para texto, layout ou erro que não muda regra, entrega.mjs pequena "<título>".';
    return { ok: false, passo, motivo: `O branch ${entrega.branch ?? '(solto)'} não é de uma entrega. ${passo}` };
  }
  if (entrega.tipo === 'ajuste') {
    const { tamanho, motivos } = medir(raiz, config);
    if (tamanho === 'pequena') return { ok: true };
    const passo = 'Mostre isso à pessoa e siga pela /devkit-plano, num branch de entrega.';
    return { ok: false, passo, motivo: `Isto deixou de ser uma correção pequena: ${motivos.join('; ')}. ${passo}` };
  }
  const base = lerRegras(raiz);
  const livro = lerLivro(raiz);
  for (const [tipo, skill] of [['plano', '/devkit-plano'], ['tarefas', '/devkit-tarefas']]) {
    if (aprovada(livro, tipo, entrega.nome, impressaoDe(raiz, tipo, entrega.nome, base))) continue;
    const jaTeve = livro.some((a) => a.tipo === tipo && a.alvo === entrega.nome);
    const oque = tipo === 'plano' ? 'O plano' : 'A lista de tarefas';
    const motivo = jaTeve ? `${oque} de ${entrega.nome} mudou depois do ok (o texto, o esboço ou uma regra que ele cita).` : `${oque} de ${entrega.nome} ainda não tem o ok da pessoa.`;
    return { ok: false, passo: skill, motivo: `${motivo} O código espera: siga pela ${skill}.` };
  }
  return { ok: true };
}

export function podeAbrirPr(raiz) {
  const entrega = entregaAtual(raiz);
  if (!entrega.tipo) return { ok: false, motivo: `O branch ${entrega.branch ?? '(solto)'} não é de uma entrega nem de um ajuste.` };
  if (aprovada(lerLivro(raiz), 'pr', entrega.nome, impressaoDe(raiz, 'pr', entrega.nome, null))) return { ok: true };
  return { ok: false, motivo: `A PR de ${entrega.nome} não tem o ok da pessoa para este commit. Siga pela /devkit-entrega: ela roda a revisão e pede o ok com aprovacao.mjs pedir pr.` };
}

// O commit: vale para quem escreveu pelo editor, por comando ou à mão.
export function conferirCommit(raiz, config) {
  const nomes = (git(raiz, ['-c', 'core.quotepath=false', 'diff', '--cached', '--name-only']) ?? '').split('\n').filter(Boolean);
  const problemas = [];
  const segredos = segredosNoCommit(raiz, nomes);
  if (segredos.length) problemas.push(...segredos, `Senha, chave e token não entram no git, nem para tirar depois: ficam no .env ou num arquivo montado. Tire do commit e, se o valor já foi para fora da máquina, troque. Não é segredo? Escreva "${MARCA} <motivo>" num comentário na mesma linha.`);
  if (nomes.some((n) => ehCodigo(config, n))) {
    const pode = podeCodar(raiz, config);
    if (!pode.ok) problemas.push(pode.motivo);
  }
  if (nomes.includes(CAMINHOS.livro)) {
    const tirou = (git(raiz, ['diff', '--cached', '--unified=0', '--', CAMINHOS.livro]) ?? '').split('\n').some((l) => l.startsWith('-') && !l.startsWith('---'));
    if (tirou) problemas.push(`${CAMINHOS.livro} só cresce: uma aprovação registrada não se muda nem se apaga.`);
  }
  if (nomes.some((n) => n.startsWith(`${CAMINHOS.regras}/`))) {
    try {
      execFileSync(process.execPath, [join(raiz, '.devkit/scripts/mapa.mjs'), 'checar'], { cwd: raiz, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (erro) {
      const saida = erro.stdout ? JSON.parse(erro.stdout) : { problemas: [{ documento: CAMINHOS.regras, mensagem: String(erro.stderr) }] };
      problemas.push(...saida.problemas.map((p) => `${p.documento}${p.linha ? `:${p.linha}` : ''}: ${p.mensagem}`));
    }
  }
  return problemas;
}
