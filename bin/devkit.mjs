#!/usr/bin/env node
import { resolve } from 'node:path';
import { instalar } from '../src/instalar.mjs';

const USO = `Uso: devkit instalar [pasta] [--produto "Nome"]
  Põe o devkit no projeto, ou atualiza o que é do kit. O que é do projeto fica como está.`;

const [comando, ...args] = process.argv.slice(2);
const i = args.indexOf('--produto');
const produto = i === -1 ? undefined : args.splice(i, 2)[1];
if (comando !== 'instalar' || args.length > 1 || args[0]?.startsWith('-') || (i !== -1 && !produto)) {
  process.stderr.write(`${USO}\n`);
  process.exitCode = 2;
} else {
  try {
    const { versao, novo, avisos } = instalar(resolve(args[0] ?? '.'), { produto });
    process.stdout.write(`devkit ${versao} ${novo ? 'instalado' : 'atualizado'}.${novo ? ' Abra o Claude Code na pasta e comece pela /devkit-regras.' : ''}\n`);
    for (const a of avisos) process.stderr.write(`Atenção: ${a}\n`);
  } catch (erro) {
    process.stderr.write(`${erro.message}\n`);
    process.exitCode = 1;
  }
}
