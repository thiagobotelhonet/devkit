// Revisão das migrações alteradas num PR: operação destrutiva no Up() e SQL idempotente para quem revisa.
// CHANGED_FILES: caminhos alterados, um por linha. PR_LABELS: labels do PR, separados por vírgula.
// --sql gera back/artifacts/migrations/<Modulo>.sql com `dotnet ef migrations script --idempotent` (não conecta no banco).
// Uso local: CHANGED_FILES="$(git diff --name-only origin/main...)" node back/scripts/check-migrations.mjs --sql
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, mkdirSync, appendFileSync } from 'node:fs';
import { resolve, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..'); // raiz do repositório (o script mora em back/scripts)
const approvalLabel = 'destructive-migration-approved';
const labels = (process.env.PR_LABELS ?? '').split(',').map(label => label.trim());
const migrationFile = /^back\/src\/modules\/(Module\.([A-Za-z0-9]+))\/Migrations\/(\d{14}_[A-Za-z0-9_]+)\.cs$/;
const changed = (process.env.CHANGED_FILES ?? '').split('\n').map(line => line.trim().replaceAll('\\', '/')).filter(Boolean)
  .map(file => migrationFile.exec(file)).filter(match => match && !match[3].endsWith('.Designer'))
  .filter(match => existsSync(resolve(root, match[0])));

// Perda de dado ou quebra da versão anterior em execução durante o deploy. Só o Up(): o Down() de qualquer
// migração aditiva é cheio de DropTable e não é executado pelo migrador.
const destructive = [
  [/\.\s*(DropTable|DropColumn|DropSchema|DropSequence)\s*\(/, 'remove estrutura com dado'],
  [/\.\s*(RenameTable|RenameColumn)\s*\(/, 'renomeia: a versão em execução deixa de encontrar o nome antigo'],
  [/\.\s*(AlterColumn)\s*(?:<[^>]+>)?\s*\(/, 'altera coluna: tipo, tamanho ou nulidade podem truncar ou recusar dado']
];
// SQL manual tem várias instruções separadas por ; dentro de um literal só: a busca percorre o Up() inteiro, mas
// dentro do literal ("...", @"...", $"..." ou """...""") da chamada. Escape \" e aspas duplicadas não fecham a string.
// Limite: SQL montado por concatenação ou variável não é lido.
const destructiveSql = /\.\s*Sql\s*\(\s*[@$]*"(?:\\.|""|[^"])*?\b(DROP|DELETE|TRUNCATE|UPDATE)\b/gis;
const findings = [];
for (const [path, , , migration] of changed) {
  const source = readFileSync(resolve(root, path), 'utf8');
  const up = source.split(/protected\s+override\s+void\s+Down\s*\(/)[0].split(/protected\s+override\s+void\s+Up\s*\(/)[1] ?? '';
  for (const statement of up.split(/;\s*\n/)) {
    for (const [pattern, reason] of destructive) {
      const hit = pattern.exec(statement);
      if (hit) findings.push(`${migration}: \`${hit[1]}\` — ${reason}`);
    }
  }
  for (const [, keyword] of up.matchAll(destructiveSql))
    findings.push(`${migration}: \`Sql (${keyword.toUpperCase()})\` — SQL manual que apaga ou reescreve dado`);
}

const lines = [];
if (!changed.length) lines.push('- ✅ nenhuma migração alterada');
for (const [, , module, migration] of changed) lines.push(`- 🗂️ ${module} — ${migration}`);
for (const finding of findings) lines.push('- ⚠️ ' + finding);

if (process.argv.includes('--sql') && changed.length) {
  mkdirSync(resolve(root, 'back/artifacts/migrations'), { recursive: true });
  for (const name of [...new Set(changed.map(match => match[2]))]) {
    const project = `src/modules/Module.${name}`;
    // O script parte da migração anterior à primeira alterada: mostra só o que este PR acrescenta ao banco.
    const all = readdirSync(resolve(root, 'back', project, 'Migrations')).filter(f => /^\d{14}_.+\.cs$/.test(f) && !f.endsWith('.Designer.cs'))
      .map(f => basename(f, '.cs')).sort();
    const first = changed.filter(match => match[2] === name).map(match => match[3]).sort()[0];
    const from = all[all.indexOf(first) - 1] ?? '0';
    const output = resolve(root, `back/artifacts/migrations/${name}.sql`);
    execFileSync('dotnet', ['ef', 'migrations', 'script', from, '--idempotent', '--project', project,
      '--startup-project', 'src/hosts/Host.Api', '--context', `${name}DbContext`, '--output', output],
      { cwd: resolve(root, 'back'), stdio: ['ignore', 'inherit', 'inherit'] }); // o manifesto do dotnet-ef está em back/.config
    lines.push(`- 📄 \`artifacts/migrations/${name}.sql\` gerado a partir de \`${from}\` (artifact \`migration-sql\`)`);
  }
}

const blocked = findings.length && !labels.includes(approvalLabel);
if (findings.length) lines.push(blocked
  ? `- ❌ operação destrutiva sem o label \`${approvalLabel}\`: revise o plano de deploy (expandir e contrair, backup) e aplique o label`
  : `- ✅ operação destrutiva aprovada pelo label \`${approvalLabel}\``);
const summary = lines.join('\n');
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, '### Migrações\n\n' + summary + '\n');
if (blocked) process.exit(1);
