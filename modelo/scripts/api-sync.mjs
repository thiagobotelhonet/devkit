#!/usr/bin/env node
// Depois de mudar a API: gera a migração do banco e atualiza o contrato que o painel usa (os tipos em
// admin/src/shared/api/api-contract.gen.ts). Precisa do Docker, porque o contrato sai da API de teste.
//
// Uso (da raiz):
//   node scripts/api-sync.mjs                                    só o contrato
//   node scripts/api-sync.mjs --migration Customers AddCustomers  a migração do módulo e o contrato
// O --migration se repete quando a mudança pega mais de um módulo: o contrato sai uma vez só.
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { GeneratorError, modulePaths, UsageError } from './lib/api-templates.mjs';
import { at, exists, main } from './lib/api-templates-dotnet.mjs';

const USAGE = 'Uso: node scripts/api-sync.mjs [--migration <Módulo> <Nome>]...\nEx.: node scripts/api-sync.mjs --migration Customers AddCustomers';
const DOCUMENT = 'back/artifacts/openapi.json';

function run(what, command, args, { cwd, env = {} }) {
  const start = Date.now();
  const result = spawnSync(command, args, {
    cwd: at(cwd), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, shell: process.platform === 'win32' && command === 'corepack',
    env: { ...process.env, DOTNET_NOLOGO: '1', DOTNET_CLI_TELEMETRY_OPTOUT: '1', ...env },
  });
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}\n${result.error?.message ?? ''}`.trim();
  if (result.status !== 0) throw new GeneratorError(`${what}: não terminou.\n${output.split('\n').slice(-20).join('\n')}`);
  console.log(`${what} (${Math.round((Date.now() - start) / 1000)} s)`);
  return output;
}

main((argv) => {
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(USAGE);
    return 0;
  }
  const migrations = [];
  for (let index = 0; index < argv.length; index += 3) {
    const [option, module, name] = argv.slice(index, index + 3);
    if (option !== '--migration' || !/^[A-Z]\w+$/.test(module ?? '') || !/^[A-Z]\w+$/.test(name ?? '')) throw new UsageError(USAGE);
    if (!exists(modulePaths(module).folder)) throw new GeneratorError(`${modulePaths(module).folder} não existe. Informe o módulo sem o prefixo Module. (Customers).`);
    migrations.push({ module, name });
  }

  if (migrations.length) run('Ferramentas do .NET', 'dotnet', ['tool', 'restore'], { cwd: 'back' });
  for (const { module, name } of migrations) {
    run(`Migração ${name} em Module.${module}`, 'dotnet', ['ef', 'migrations', 'add', name, '--project', `src/modules/Module.${module}`,
      '--startup-project', 'src/hosts/Host.Api', '--context', `${module}DbContext`, '--output-dir', 'Migrations'], { cwd: 'back' });
  }

  // O teste não falha quando não grava: o arquivo antigo sai antes, para não passar pelo novo.
  rmSync(at(DOCUMENT), { force: true });
  mkdirSync(at('back/artifacts'), { recursive: true });
  run('Contrato da API', 'dotnet', ['test', 'tests/Tests.Integration', '--filter', 'FullyQualifiedName~OpenApiDocumentExportTests'], { cwd: 'back', env: { OPENAPI_EXPORT_PATH: at(DOCUMENT) } });
  if (!exists(DOCUMENT)) throw new GeneratorError('O teste rodou, mas não gravou o contrato.');
  run('Tipos do painel', 'corepack', ['pnpm', 'api:types'], { cwd: 'admin' });

  const folders = migrations.map(({ module }) => `back/src/modules/Module.${module}/Migrations/`);
  console.log(`\n${folders.length ? `Revise a migração em ${folders.join(' e em ')} (NET-52). ` : ''}Confira os tipos: corepack pnpm typecheck, em admin/.`);
  return 0;
});
