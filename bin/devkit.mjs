#!/usr/bin/env node
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { instalar } from '../src/instalar.mjs';
import { novo } from '../src/novo.mjs';

const USO = `Uso:
  devkit novo <pasta> --produto "Nome" [--artigo a] [--portas 24000]
    Cria um projeto do zero: API em .NET, admin em React, login, banco e o devkit.
    --artigo a: para nome feminino, como "a Loja". Sem ele, os textos dizem "o Portal".
  devkit instalar [pasta] [--produto "Nome"]
    Põe o devkit num projeto que já existe, ou atualiza o que é do kit. O que é do projeto fica como está.`;

function ler(args) {
  try {
    const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { produto: { type: 'string' }, portas: { type: 'string' }, artigo: { type: 'string' } } });
    const [comando, pasta, ...resto] = positionals;
    const certo = comando === 'novo' ? pasta && values.produto : comando === 'instalar' && values.portas === undefined && values.artigo === undefined && values.produto !== '';
    return certo && !resto.length ? { comando, pasta, ...values } : null;
  } catch {
    return null;
  }
}

const pedido = ler(process.argv.slice(2));
if (!pedido) {
  process.stderr.write(`${USO}\n`);
  process.exitCode = 2;
} else {
  const dizer = (texto) => process.stdout.write(`${texto}\n`);
  try {
    let avisos;
    if (pedido.comando === 'novo') {
      const r = novo(pedido.pasta, { produto: pedido.produto, artigo: pedido.artigo, portaBase: pedido.portas === undefined ? undefined : Number(pedido.portas), avisar: dizer });
      avisos = r.avisos;
      dizer(`Projeto ${r.nomes.exibido} criado em ${r.destino}${r.commit ? ', com o primeiro commit' : ''}. Portas locais: ${r.base} a ${r.base + 99}.`);
      dizer('Suba o ambiente nessa pasta: node scripts/ambiente.mjs subir. Depois abra o Claude Code nela e comece pela /devkit-regras.');
    } else {
      const r = instalar(resolve(pedido.pasta ?? '.'), { produto: pedido.produto });
      avisos = r.avisos;
      dizer(`devkit ${r.versao} ${r.novo ? 'instalado. Abra o Claude Code na pasta e comece pela /devkit-regras.' : 'atualizado.'}`);
    }
    for (const a of avisos) process.stderr.write(`Atenção: ${a}\n`);
  } catch (erro) {
    process.stderr.write(`${erro.message}\n`);
    process.exitCode = 1;
  }
}
