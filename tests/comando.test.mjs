import assert from 'node:assert/strict';
import { test } from 'node:test';
import { motivoDaBarreira } from '../core/hooks/trava-comando.mjs';
import { comandosDe } from '../core/scripts/lib/comando.mjs';

const nao = () => ({ ok: false, motivo: 'sem ok' });
const barra = (c) => motivoDaBarreira(c, nao) !== null;

test('acha o comando onde ele estiver', () => {
  for (const c of [
    'gh pr create --fill',
    'cd admin && gh pr create',
    'git push -u origin x && gh pr create --title "a b"',
    'GH_TOKEN="$(gh auth token --user x)" gh pr create',
    'gh -R dono/repo pr create',
    'env A=1 gh pr create',
    'timeout 60 gh pr create',
    '/usr/bin/gh pr create',
    'echo "$(gh pr create)"',
    'gh pr create --body "$(cat <<\'EOF\'\noi\nEOF\n)"',
    'gh \\\n pr create',
    'gh api repos/a/b/pulls -f title=x',
    'gh api -X POST repos/a/b/pulls',
    'gh api -X PUT repos/a/b/pulls/1/merge',
    'if true; then gh pr create; fi',
  ])
    assert.ok(barra(c), c);
});

test('texto que só fala do comando passa', () => {
  for (const c of [
    'git commit -m "explica gh pr create"',
    "echo 'gh pr merge'",
    'cat > a.md <<EOF\ngh pr create\nEOF',
    'gh pr view 1',
    'gh pr list',
    'gh api repos/a/b/pulls',
    'gh api repos/a/b/pulls/1/comments -f body=x',
    'grep -r "gh pr create" .',
    'gh pr create --dry-run',
  ])
    assert.ok(!barra(c), c);
});

test('separa comandos, junta redirecionamento e ignora o corpo do heredoc', () => {
  const lidos = (c) => comandosDe(c).map((x) => [...x].join(' '));
  assert.deepEqual(lidos('a b 2>&1 | c; d'), ['a b 2>&1', 'c', 'd']);
  assert.deepEqual(lidos('cat <<EOF > x\nrm tudo\nEOF\nls'), ['cat > x', 'ls']);
});
