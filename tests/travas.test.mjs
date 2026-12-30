import assert from 'node:assert/strict';
import { test } from 'node:test';
import { motivoDaBarreira } from '../core/hooks/trava-comando.mjs';
import { TAREFAS, ate, projeto } from './apoio.mjs';

test('código fora de entrega é barrado no editor e no commit; documento passa', (t) => {
  const p = projeto(t);
  const r = p.editar('back/src/Pedido.cs');
  assert.equal(r.saida, 2);
  assert.match(r.erro, /não é de uma entrega/);
  assert.equal(p.editar('docs/regras/pedidos.md').saida, 0);
  p.escrever('back/src/Pedido.cs', 'class Pedido {}');
  p.git('add', '-A');
  const c = p.gitTenta('commit', '-m', 'x');
  assert.equal(c.status, 1);
  assert.match(c.stderr, /commit barrado/);
});

test('o código abre com plano e tarefas aprovados, e fecha quando algo aprovado muda', (t) => {
  const p = ate(t, 'plano');
  assert.match(p.editar('back/src/Pedido.cs').erro, /lista de tarefas .* ainda não tem o ok/);
  p.script('aprovacao', 'pedir', 'tarefas');
  p.digitar('aprovado');
  assert.equal(p.editar('back/src/Pedido.cs').saida, 0);

  // Marcar pronta, anotar e corrigir não derrubam o ok.
  const tarefas = `${p.pasta}/tarefas.md`;
  const boa = p.ler(tarefas);
  p.escrever(tarefas, boa.replace('- [ ] T01', '- [x] T01').replace('Próximo passo: T01', 'Próximo passo: T02').replace('- Nenhuma', '- [ ] C01 RN-PED-01 Acertar o limite + teste'));
  assert.equal(p.editar('back/src/Pedido.cs').saida, 0);
  p.escrever(tarefas, TAREFAS({ tarefas: ['- [ ] T01 RN-PED-01 Fazer diferente + teste'] }));
  assert.match(p.editar('back/src/Pedido.cs').erro, /mudou depois do ok/);
  p.escrever(tarefas, boa);
  assert.equal(p.editar('back/src/Pedido.cs').saida, 0);

  // Regra citada que muda derruba o plano.
  p.escrever('docs/regras/pedidos.md', p.ler('docs/regras/pedidos.md').replace('24 horas', '48 horas'));
  const r = p.editar('back/src/Pedido.cs');
  assert.equal(r.saida, 2);
  assert.match(r.erro, /O plano .* mudou depois do ok/);
});

test('correção pequena anda sozinha até crescer ou tocar em assunto sensível', (t) => {
  const p = projeto(t);
  assert.equal(p.script('entrega', 'pequena', 'Corrigir o texto do botão').json.branch, 'ajuste/corrigir-o-texto-do-botao');
  p.escrever('admin/src/botao.tsx', 'export const Botao = 1;\n');
  assert.equal(p.editar('admin/src/botao.tsx').saida, 0);
  p.escrever('admin/src/grande.tsx', 'const a = 1;\n'.repeat(121));
  assert.match(p.editar('admin/src/botao.tsx').erro, /deixou de ser uma correção pequena: 12\d linhas/);
  p.escrever('admin/src/grande.tsx', '');
  p.escrever('back/src/Payments/Refund.cs', 'class A {}\n');
  assert.match(p.editar('admin/src/botao.tsx').erro, /dinheiro/);
});

test('ninguém além da pessoa mexe no livro e nas travas', (t) => {
  const p = ate(t, 'tarefas');
  for (const arquivo of ['docs/aprovacoes.jsonl', '.devkit/saida/pendente.json', '.devkit/hooks/aprovado.mjs', '.devkit/scripts/lib/travas.mjs']) assert.equal(p.editar(arquivo).saida, 2, arquivo);
  for (const comando of [
    'echo x >> docs/aprovacoes.jsonl',
    'cat a > docs/aprovacoes.jsonl',
    'node -e "fs.appendFileSync(\'docs/aprovacoes.jsonl\', x)"',
    'echo \'{"prompt":"aprovado"}\' | node .devkit/hooks/aprovado.mjs',
    'sed -i s/a/b/ docs/aprovacoes.jsonl',
    'git commit --no-verify -m x',
    'git commit -nm x',
    'git -c core.hooksPath=/dev/null commit -m x',
    'git config core.hooksPath /tmp',
    'git config --unset core.hooksPath',
    'git config unset core.hooksPath',
  ])
    assert.ok(motivoDaBarreira(comando, () => ({ ok: true })), comando);
  for (const comando of ['cat docs/aprovacoes.jsonl', 'git add docs/aprovacoes.jsonl', 'git commit -m "sem --no-verify"', 'git config --get core.hooksPath', 'git config core.hooksPath', 'git commit -m "nova conferência"', 'pnpm test']) assert.equal(motivoDaBarreira(comando, () => ({ ok: true })), null, comando);

  assert.equal(p.rodar('echo x >> docs/aprovacoes.jsonl').saida, 2);

  p.commit('ok');
  p.escrever('docs/aprovacoes.jsonl', '');
  p.git('add', '-A');
  assert.match(p.gitTenta('commit', '-m', 'x').stderr, /só cresce/);
});

test('regra quebrada não entra no commit', (t) => {
  const p = ate(t, 'regra');
  p.escrever('docs/regras/pedidos.md', p.ler('docs/regras/pedidos.md').replace('24 horas', '48 horas'));
  p.git('add', '-A');
  assert.match(p.gitTenta('commit', '-m', 'x').stderr, /pedidos\.md:\d+: RN-PED-01 está Validada sem o ok/);
});

test('a sessão nova sabe onde parou', (t) => {
  const p = ate(t, 'tarefas');
  const { contexto } = p.hook('sessao', {});
  assert.match(contexto, /Entrega em andamento: Cancelar pedido \(0 de 2 prontas\)/);
  assert.match(contexto, /\/devkit-implementar, a partir de T01/);
  assert.match(contexto, /Próximo passo: T01/);
});
