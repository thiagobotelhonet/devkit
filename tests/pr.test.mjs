import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ate, projeto } from './apoio.mjs';

test('do código à PR: falta de teste, etapa que não rodou, ok e mudança depois do ok', (t) => {
  const p = ate(t, 'tarefas');
  const pr = () => p.rodar('gh pr create --title x --body y');
  assert.equal(pr().saida, 2);
  p.escrever('back/src/Pedido.cs', 'class Pedido {}\n');
  p.commit('código');
  let r = p.script('aprovacao', 'pedir', 'pr');
  assert.equal(r.saida, 1);
  for (const esperado of [/T01 não está pronta/, /RN-PED-01 sem teste na API/, /conferencia não rodou/, /revisão não rodou/]) assert.match(r.erro, esperado);

  p.escrever('back/tests/PedidoTests.cs', '[Fact] public void RN_PED_01_recusa() {}\n');
  p.escrever(`${p.pasta}/tarefas.md`, p.ler(`${p.pasta}/tarefas.md`).replaceAll('- [ ]', '- [x]'));
  for (const etapa of ['conferencia', 'revisao']) {
    p.script('entrega', 'marco', etapa, 'inicio');
    p.script('entrega', 'marco', etapa, 'fim', '0');
  }
  assert.match(p.script('aprovacao', 'pedir', 'pr').erro, /fora do commit/);
  p.commit('testes');
  r = p.script('aprovacao', 'pedir', 'pr');
  assert.equal(r.saida, 0, r.erro);
  assert.equal(pr().saida, 2);
  p.digitar('aprovado');
  assert.equal(pr().saida, 0);
  p.commit('registra o ok');
  assert.equal(pr().saida, 0, 'o commit do próprio livro não derruba o ok');
  assert.equal(p.rodar('gh pr merge 1').saida, 2);
  p.escrever('back/src/Pedido.cs', 'class Pedido { int a; }\n');
  p.commit('mais');
  assert.match(pr().erro, /não tem o ok da pessoa para este commit/);
});

test('teste apagado ou pulado aparece antes da PR', (t) => {
  const p = projeto(t);
  p.gitTenta('config', '--local', 'core.hooksPath', '/dev/null');
  p.escrever('back/tests/ATests.cs', '[Fact] public void A() {}\n[Fact] public void B() {}\n');
  p.escrever('admin/src/a.test.ts', "it('a', () => {})\n");
  p.commit('base');
  p.gitTenta('config', '--local', 'core.hooksPath', '.devkit/git-hooks');
  p.script('entrega', 'pequena', 'Ajuste');
  p.escrever('back/tests/ATests.cs', '[Fact] public void A() {}\n');
  p.escrever('admin/src/a.test.ts', "it.skip('a', () => {})\n");
  p.script('entrega', 'marco', 'revisao', 'inicio');
  p.script('entrega', 'marco', 'revisao', 'fim', '0');
  p.commit('ajuste');
  const r = p.script('aprovacao', 'pedir', 'pr');
  assert.equal(r.saida, 0, r.erro);
  assert.match(r.json.avisos.join('\n'), /1 teste\(s\) a menos/);
  assert.match(r.json.avisos.join('\n'), /pulado ou isolado/);
});
