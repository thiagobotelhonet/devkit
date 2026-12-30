import assert from 'node:assert/strict';
import { test } from 'node:test';
import { projeto } from './apoio.mjs';

test('a lição só vale depois do sim, e só para a etapa dela', (t) => {
  const p = projeto(t);
  assert.equal(p.script('licao', 'propor', 'regras', 'fuso | horário', 'Perguntar o fuso').json.id, 'L-01');
  assert.equal(p.script('licao', 'propor', 'qa', 'x', 'Olhar o console').json.id, 'L-02');
  assert.deepEqual(p.script('licao', 'para', 'regras').json.conferir, []);
  p.script('licao', 'aceitar', 'L-01');
  p.script('licao', 'recusar', 'L-02');
  assert.deepEqual(p.script('licao', 'para', 'regras').json.conferir, [{ id: 'L-01', conferir: 'Perguntar o fuso' }]);
  assert.deepEqual(p.script('licao', 'para', 'qa').json.conferir, []);
  assert.equal(p.script('licao', 'aceitar', 'L-09').saida, 1);
});
