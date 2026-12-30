import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLANO, TAREFAS, ate } from './apoio.mjs';

test('o plano reprovado não chega à pessoa', (t) => {
  const p = ate(t, 'entrega');
  const casos = [
    [PLANO({ linhas: ['| RN-PED-09 | sim | sim |'] }), /RN-PED-09 não existe/],
    [PLANO({ linhas: ['| RN-PED-01 | não: sem API | não: sem tela |'] }), /sem nenhum teste/],
    [PLANO({ linhas: ['| RN-PED-01 | talvez | sim |'] }), /coluna API/],
    [PLANO({ linhas: [] }), /nenhuma regra na tabela/],
    [PLANO({ esboco: 'esboco.html' }), /chame a \/devkit-design/],
    [PLANO().replace('## Riscos\n\nNenhum.', '## Riscos'), /"## Riscos" está vazia/],
    [PLANO({ extra: '\nO cliente pode cancelar o próprio pedido até 24 horas depois da criação.\n' }), /copia o texto da RN-PED-01/],
    [PLANO({ extra: `\n${'linha\n'.repeat(100)}` }), /o limite é uma página/],
    [PLANO({ extra: '\n[DECIDIR: qual]\n' }), /ficou por resolver/],
  ];
  for (const [texto, esperado] of casos) {
    p.escrever(`${p.pasta}/plano.md`, texto);
    const r = p.script('aprovacao', 'pedir', 'plano');
    assert.equal(r.saida, 1, String(esperado));
    assert.match(r.erro, esperado);
  }
});

test('as tarefas: regra sem tarefa, sem teste, fora do plano e fora de ordem', (t) => {
  const p = ate(t, 'plano');
  const casos = [
    [['- [ ] T01 [técnica] Criar'], /RN-PED-01 está no plano e não tem tarefa/],
    [['- [ ] T01 RN-PED-01 Recusar'], /sem "\+ teste"/],
    [['- [ ] T01 RN-PED-01 Recusar + teste', '- [ ] T02 RN-PED-05 Outra + teste'], /RN-PED-05, que não está no plano/],
    [['- [ ] T01 RN-PED-01 Recusar + teste (depois de T02)', '- [ ] T02 [técnica] Criar'], /depende de T02, que não vem antes/],
    [['- [ ] Fazer tudo'], /fora do formato/],
  ];
  for (const [tarefas, esperado] of casos) {
    p.escrever(`${p.pasta}/tarefas.md`, TAREFAS({ tarefas }));
    const r = p.script('entrega', 'checar', 'tarefas');
    assert.equal(r.saida, 1, String(esperado));
    assert.match(r.json.problemas.join('\n'), esperado);
  }
});

test('tarefas só depois do plano aprovado', (t) => {
  const p = ate(t, 'entrega');
  assert.match(p.script('aprovacao', 'pedir', 'tarefas').erro, /O plano não está aprovado/);
});
