import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOCUMENTO, PLANO, projeto } from './apoio.mjs';

const livro = (p) => (p.existe('docs/aprovacoes.jsonl') ? p.ler('docs/aprovacoes.jsonl').trim().split('\n').map((l) => JSON.parse(l)) : []);

test('a pessoa digita aprovado: a regra vira Validada e o livro ganha uma linha', (t) => {
  const p = projeto(t);
  p.escrever('docs/regras/pedidos.md', DOCUMENTO({ regras: [{ id: 'RN-PED-01' }, { id: 'RN-PED-02' }] }));
  assert.equal(p.script('aprovacao', 'pedir', 'regras', 'RN-PED-01').saida, 0);
  assert.match(p.digitar('Aprovado!').contexto, /ok da pessoa registrado/);
  assert.equal(p.ler('docs/regras/pedidos.md').match(/\*\*Status:\*\* (\w+)/g).join(), '**Status:** Validada,**Status:** Rascunho');
  const [linha] = livro(p);
  assert.equal(linha.quem, 'Ana Teste');
  assert.equal(linha.alvo, 'RN-PED-01');
  assert.equal(p.script('mapa', 'checar').saida, 0);
});

test('só a palavra sozinha vale, e só com pedido aberto', (t) => {
  const p = projeto(t);
  p.escrever('docs/regras/pedidos.md', DOCUMENTO({ regras: [{ id: 'RN-PED-01' }] }));
  assert.equal(p.digitar('aprovado').contexto, null);
  p.script('aprovacao', 'pedir', 'regras', 'RN-PED-01');
  assert.match(p.digitar('aprovado, mas muda para 48 horas').contexto, /continua aberto/);
  assert.equal(p.digitar('não está aprovado').contexto, null);
  assert.deepEqual(livro(p), []);
});

test('texto que mudou depois do pedido não é aprovado', (t) => {
  const p = projeto(t);
  p.escrever('docs/regras/pedidos.md', DOCUMENTO({ regras: [{ id: 'RN-PED-01' }] }));
  p.script('aprovacao', 'pedir', 'regras', 'RN-PED-01');
  p.escrever('docs/regras/pedidos.md', p.ler('docs/regras/pedidos.md').replace('24 horas', '48 horas'));
  assert.match(p.digitar('aprovado').contexto, /NÃO foi registrado/);
  assert.deepEqual(livro(p), []);
});

test('conflito, lacuna e impedimento abertos seguram a validação', (t) => {
  const p = projeto(t);
  for (const [tipo, nome] of [['CF', 'conflito'], ['LC', 'lacuna'], ['IM', 'impedimento']]) {
    p.escrever('docs/regras/pedidos.md', DOCUMENTO({ regras: [{ id: 'RN-PED-01' }], abertos: [[`${tipo}-PED-01`, 'RN-PED-01', 'x', 'y', 'Aberto']] }));
    const r = p.script('aprovacao', 'pedir', 'regras', 'RN-PED-01');
    assert.equal(r.saida, 1);
    assert.match(r.erro, new RegExp(`${nome} aberto`));
  }
});

test('impedimento adiado deixa validar e segura o plano', (t) => {
  const p = projeto(t);
  p.escrever('docs/regras/pedidos.md', DOCUMENTO({ regras: [{ id: 'RN-PED-01' }], abertos: [['IM-PED-01', 'RN-PED-01', 'sem contrato', 'assinar', 'Adiado: Ana, 2026-11-20, até o contrato sair']] }));
  assert.equal(p.script('aprovacao', 'pedir', 'regras', 'RN-PED-01').saida, 0);
  p.digitar('aprovado');
  p.commit();
  const { pasta } = p.script('entrega', 'nova', 'Cancelar pedido').json;
  p.escrever(`${pasta}/plano.md`, PLANO());
  assert.match(p.script('aprovacao', 'pedir', 'plano').erro, /impedimento em aberto \(IM-PED-01\)/);
});

test('regra que depende de Rascunho só valida junto com ele', (t) => {
  const p = projeto(t);
  p.escrever('docs/regras/pedidos.md', DOCUMENTO({ regras: [{ id: 'RN-PED-01', extra: '**Depende de:** RN-PED-02' }, { id: 'RN-PED-02' }] }));
  assert.match(p.script('aprovacao', 'pedir', 'regras', 'RN-PED-01').erro, /valide as duas juntas/);
  assert.equal(p.script('aprovacao', 'pedir', 'regras', 'RN-PED-01', 'RN-PED-02').saida, 0);
});
