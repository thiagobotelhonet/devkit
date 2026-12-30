import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lerDocumento } from '../core/scripts/lib/regras.mjs';
import { DOCUMENTO, REGRA, ate, projeto } from './apoio.mjs';

const mensagens = (r) => r.json.problemas.map((p) => p.mensagem).join('\n');

test('documento no formato passa, e o exemplo do modelo também', async (t) => {
  const p = projeto(t);
  p.escrever('docs/regras/pedidos.md', DOCUMENTO({ regras: [{ id: 'RN-PED-01' }] }));
  const r = p.script('mapa', 'checar');
  assert.equal(r.saida, 0, mensagens(r));
  assert.deepEqual(r.json.regras, { total: 1, validadas: 0, rascunho: 1, descontinuadas: 0 });

  const modelo = p.ler('.claude/skills/devkit-regras/modelo.md').match(/```markdown\n([\s\S]*?)\n```/)[1];
  const doc = lerDocumento(modelo, 'pedidos.md');
  assert.deepEqual(doc.problemas, []);
  assert.equal(doc.regras.length, 1);
  assert.deepEqual(doc.regras[0].ligacoes, [{ tipo: 'depende', para: 'RN-ACE-01' }, { tipo: 'assunto', para: 'RN-FAT-02' }]);
  assert.equal(doc.abertos[0].tipo, 'conflito');
});

test('o checar reprova o que quebraria a leitura', (t) => {
  const p = projeto(t);
  const casos = [
    [DOCUMENTO({ regras: [{ id: 'RN-XYZ-01' }] }), /não usa o prefixo/],
    [DOCUMENTO({ regras: [{ id: 'RN-PED-01' }, { id: 'RN-PED-01' }] }), /repetida/],
    [DOCUMENTO({ regras: [{ id: 'RN-PED-01', status: 'Aprovada' }] }), /status "Aprovada"/],
    [DOCUMENTO({ regras: [{ id: 'RN-PED-01', prioridade: 'alta' }] }), /prioridade "alta"/],
    [DOCUMENTO({ regras: [{ id: 'RN-PED-01' }] }).replace('**Quem:** Cliente\n', ''), /sem "\*\*Quem:\*\*"/],
    [DOCUMENTO({ regras: [{ id: 'RN-PED-01' }] }).replace('Quando Bruno cancela\n', ''), /sem cenário/],
    [DOCUMENTO({ regras: [{ id: 'RN-PED-01' }] }).replace('### RN-PED-01 · ', '### RN-PED-01 - '), /título fora do formato/],
    [DOCUMENTO({ regras: [{ id: 'RN-PED-01', extra: '**Depende de:** RN-PED-09' }] }), /RN-PED-09, que não existe/],
    [DOCUMENTO({ regras: [{ id: 'RN-PED-01', extra: '**Depende de:** RN-PED-02' }, { id: 'RN-PED-02', extra: '**Depende de:** RN-PED-01' }] }), /em círculo/],
    [DOCUMENTO({ regras: [{ id: 'RN-PED-01', status: 'Descontinuada' }, { id: 'RN-PED-02', extra: '**Depende de:** RN-PED-01' }] }), /que está Descontinuada/],
    [DOCUMENTO({ regras: [{ id: 'RN-PED-01' }], abertos: [['CF-PED-01', 'RN-PED-01', 'x', 'y', 'Talvez']] }), /situação "Talvez"/],
    [DOCUMENTO({ regras: [{ id: 'RN-PED-01' }], abertos: [['CF-PED-01', 'RN-PED-01', 'x', 'y', 'Resolvido']] }), /sem dizer quem decidiu/],
    [DOCUMENTO({ regras: [{ id: 'RN-PED-01' }], abertos: [['CF-PED-01', 'RN-PED-07', 'x', 'y', 'Aberto']] }), /CF-PED-01 cita RN-PED-07/],
  ];
  for (const [texto, esperado] of casos) {
    p.escrever('docs/regras/pedidos.md', texto);
    const r = p.script('mapa', 'checar');
    assert.equal(r.saida, 1, String(esperado));
    assert.match(mensagens(r), esperado);
  }
});

test('Validada escrita à mão, sem o ok da pessoa, reprova', (t) => {
  const p = projeto(t);
  p.escrever('docs/regras/pedidos.md', DOCUMENTO({ regras: [{ id: 'RN-PED-01', status: 'Validada' }] }));
  assert.match(mensagens(p.script('mapa', 'checar')), /sem o ok da pessoa/);
});

test('mudar o texto de regra validada derruba o ok; prioridade e assunto não', (t) => {
  const p = ate(t, 'regra');
  assert.equal(p.script('mapa', 'checar').saida, 0);
  const texto = p.ler('docs/regras/pedidos.md');
  p.escrever('docs/regras/pedidos.md', texto.replace('**Prioridade:** P1', '**Prioridade:** P3'));
  assert.equal(p.script('mapa', 'checar').saida, 0);
  p.escrever('docs/regras/pedidos.md', texto.replace('24 horas', '48 horas'));
  assert.match(mensagens(p.script('mapa', 'checar')), /sem o ok da pessoa para este texto/);
});

test('exemplo em bloco de código e comentário não viram regra', () => {
  const texto = DOCUMENTO({ regras: [{ id: 'RN-PED-01' }] });
  const doc = lerDocumento(`${texto}\n\`\`\`\n${REGRA({ id: 'RN-PED-02' })}\n\`\`\`\n<!-- \n${REGRA({ id: 'RN-PED-03' })}\n-->\n`, 'a.md');
  assert.deepEqual(doc.regras.map((r) => r.id), ['RN-PED-01']);
});

test('vizinhas: ligação direta traz o texto; termo e documento trazem só a frase', (t) => {
  const p = projeto(t);
  p.escrever('docs/regras/pedidos.md', DOCUMENTO({ termos: ['Pedido faturado'], regras: [{ id: 'RN-PED-01', extra: '**Depende de:** RN-ACE-01' }, { id: 'RN-PED-02', titulo: 'Ver pedidos', regra: 'O cliente vê os pedidos dele.' }] }));
  p.escrever('docs/regras/acesso.md', DOCUMENTO({ titulo: 'Acesso', prefixo: 'ACE', regras: [{ id: 'RN-ACE-01', titulo: 'Entrar', regra: 'Só entra quem tem login.' }] }));
  p.escrever('docs/regras/notas.md', DOCUMENTO({ titulo: 'Notas', prefixo: 'NOT', regras: [{ id: 'RN-NOT-01', titulo: 'Nota', regra: 'O pedido faturado não muda.', extra: '**Mesmo assunto:** RN-ACE-01' }, { id: 'RN-NOT-02', titulo: 'Longe', regra: 'Nada a ver.' }] }));
  const { vizinhas } = p.script('mapa', 'vizinhas', 'RN-PED-01').json;
  assert.deepEqual(vizinhas.map((v) => [v.id, v.distancia]), [['RN-ACE-01', 1], ['RN-NOT-01', 2], ['RN-PED-02', 3]]);
  assert.match(vizinhas[0].texto, /^### RN-ACE-01/);
  assert.equal(vizinhas[1].texto, undefined);
  assert.ok(vizinhas[1].motivos.includes('termo "Pedido faturado"'));
});

test('proximo: não reaproveita código, e conta cada tipo à parte', (t) => {
  const p = projeto(t);
  p.escrever('docs/regras/pedidos.md', DOCUMENTO({ regras: [{ id: 'RN-PED-01' }, { id: 'RN-PED-07', status: 'Descontinuada' }], abertos: [['LC-PED-02', 'RN-PED-01', 'x', 'y', 'Aberto']] }));
  assert.equal(p.script('mapa', 'proximo', 'PED').json.id, 'RN-PED-08');
  assert.equal(p.script('mapa', 'proximo', 'PED', 'LC').json.id, 'LC-PED-03');
  assert.equal(p.script('mapa', 'proximo', 'NOVO').json.id, 'RN-NOVO-01');
});

test('afetados: planos, tarefas e testes que nasceram da regra', (t) => {
  const p = ate(t, 'entrega');
  p.escrever('back/tests/PedidoTests.cs', 'public void RN_PED_01_recusa() {}');
  p.escrever('back/tests/OutroTests.cs', 'public void RN_PED_010() {}');
  p.escrever('admin/src/pedido.test.tsx', "it('RN-PED-01 mostra o botão', () => {})");
  const { 'RN-PED-01': r } = p.script('mapa', 'afetados', 'RN-PED-01').json;
  assert.deepEqual(r.planos, [{ entrega: '001-cancelar-pedido', titulo: 'Cancelar pedido' }]);
  assert.deepEqual(r.tarefas.map((x) => x.tarefa), ['T02']);
  assert.deepEqual(r.testes, ['back/tests/PedidoTests.cs', 'admin/src/pedido.test.tsx']);
});

test('pagina: um arquivo só, e texto de regra não vira HTML', (t) => {
  const p = projeto(t);
  p.escrever('docs/regras/pedidos.md', DOCUMENTO({ regras: [{ id: 'RN-PED-01', regra: 'O texto </script><script>alert(1)</script> não roda.' }] }));
  assert.equal(p.script('mapa', 'pagina').saida, 0);
  const html = p.ler('.devkit/saida/mapa.html');
  assert.equal(html.match(/<script/g).length, 2);
  assert.doesNotMatch(html, /https?:\/\/(?!www\.w3\.org)/);
  assert.equal(p.git('status', '--porcelain', '--', '.devkit'), '');
});
