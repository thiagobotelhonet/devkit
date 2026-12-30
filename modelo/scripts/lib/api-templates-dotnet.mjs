// Disco e processo dos geradores da API: instalar os templates do projeto numa pasta isolada, rodar o dotnet new e o
// dotnet restore, e ler e gravar os arquivos que eles registram. As regras ficam em scripts/lib/api-templates.mjs.

import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GeneratorError, HIVE, TEMPLATES } from './api-templates.mjs';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const at = (relative) => join(root, ...relative.split('/'));
export const exists = (relative) => existsSync(at(relative));
// As regras trabalham com LF. O arquivo que um editor gravou com CRLF é lido como LF e volta a ser gravado com CRLF.
export const read = (relative) => readFileSync(at(relative), 'utf8').replaceAll('\r\n', '\n');
export const write = (relative, text) => {
  const crlf = existsSync(at(relative)) && readFileSync(at(relative), 'utf8').includes('\r\n');
  writeFileSync(at(relative), crlf ? text.replaceAll('\r\n', '\n').replaceAll('\n', '\r\n') : text);
};

/** Roda o dotnet sem eco; na falha, lança com o fim da saída, que diz o motivo. */
export function dotnet(args, { cwd = at('back'), what } = {}) {
  const result = spawnSync('dotnet', args, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, DOTNET_NOLOGO: '1', DOTNET_CLI_TELEMETRY_OPTOUT: '1' },
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
  });
  if (result.error) throw new GeneratorError(`o dotnet não executou (${result.error.message}). O SDK do back/global.json está instalado?`);
  if (result.status !== 0) {
    const tail = `${result.stdout}\n${result.stderr}`.trim().split(/\r?\n/).slice(-15).join('\n');
    throw new GeneratorError(`${what ?? `dotnet ${args[0]}`} falhou (saída ${result.status}):\n${tail}`);
  }
  return result.stdout;
}

const hive = () => at(HIVE);

/**
 * Instala os dois templates da pasta do projeto, de novo a cada execução (--force): a instalação guarda o caminho e lê
 * a pasta, então a versão usada é sempre a do clone em que o script roda. A pasta isolada (--debug:custom-hive) fica em
 * back/artifacts/, fora do Git, e não mexe nos templates instalados na máquina.
 */
export function installTemplates() {
  dotnet(['new', 'install', at(TEMPLATES.module), at(TEMPLATES.useCase), '--force', '--debug:custom-hive', hive()], {
    what: 'a instalação dos templates da API',
  });
}

/** Instancia um template do projeto na pasta back/. */
export function instantiate(shortName, name, options) {
  const args = ['new', shortName, '-n', name, '-o', '.', '--no-update-check', '--debug:custom-hive', hive()];
  for (const [option, value] of Object.entries(options)) args.push(`--${option}`, String(value));
  dotnet(args, { what: `dotnet new ${shortName}` });
}

/** Restaura a solução sem travar, para gravar os packages.lock.json novos e os alterados. */
export function restore(solution) {
  dotnet(['restore', at(solution), '--nologo', '--verbosity', 'quiet'], { what: 'o dotnet restore' });
}

/** Arquivos .cs de uma pasta, recursivo, sem bin/ e obj/. */
export function csharpFiles(relative) {
  const found = [];
  const visit = (folder) => {
    if (!existsSync(folder)) return;
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!['bin', 'obj'].includes(entry.name)) visit(join(folder, entry.name));
      } else if (entry.name.endsWith('.cs')) found.push(join(folder, entry.name));
    }
  };
  visit(at(relative));
  return found;
}

/** Arquivos de uma pasta gerada, relativos à raiz e sem saída de build, para o resumo. */
export function listRelative(relative) {
  const found = [];
  const visit = (folder, prefix) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = `${prefix}/${entry.name}`;
      if (entry.isDirectory()) {
        if (!['bin', 'obj'].includes(entry.name)) visit(join(folder, entry.name), path);
      }
      else found.push(path);
    }
  };
  if (exists(relative)) visit(at(relative), relative);
  return found.sort();
}

/** Grava as edições calculadas antes, só as que mudaram o texto. Devolve os caminhos gravados. */
export function applyEdits(edits) {
  const written = [];
  for (const { path, before, after } of edits) {
    if (before === after) continue;
    write(path, after);
    written.push(path);
  }
  return written;
}

/** Saída padrão dos scripts: 0 deu certo, 1 algo no projeto impediu, 2 argumento errado. */
export function main(run) {
  try {
    process.exitCode = run(process.argv.slice(2)) ?? 0;
  } catch (error) {
    if (error && typeof error.exitCode === 'number') {
      console.error(`Erro: ${error.message}`);
      process.exitCode = error.exitCode;
    } else {
      console.error(error?.stack ?? String(error));
      process.exitCode = 1;
    }
  }
}
