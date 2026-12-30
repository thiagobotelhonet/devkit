// UserPromptSubmit: o único lugar que registra uma aprovação. Vale quando existe um pedido aberto e a pessoa digita só
// "aprovado". Confere de novo a impressão digital: se o texto mudou depois do pedido, o ok não vale.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { contar, lerEntrada, raizDe } from './entrada.mjs';
import { apagarPedido, impressaoDe, lerPedido, registrar } from '../scripts/lib/aprovacoes.mjs';
import { CAMINHOS } from '../scripts/lib/projeto.mjs';
import { lerRegras } from '../scripts/lib/regras.mjs';

const SO_APROVADO = /^\s*(aprovad[oa]s?|aprovo)\s*[.!]*\s*$/i;

// A regra validada muda de Rascunho para Validada aqui, junto com o ok, e em nenhum outro lugar.
function validarRegras(raiz, ids, base) {
  for (const id of ids) {
    const { documento } = base.regras.get(id);
    const caminho = join(raiz, CAMINHOS.regras, documento);
    const linhas = readFileSync(caminho, 'utf8').split('\n');
    const inicio = linhas.findIndex((l) => l.startsWith(`### ${id} `));
    const status = linhas.findIndex((l, i) => i > inicio && /^\*\*Status:\*\*/.test(l));
    linhas[status] = linhas[status].replace(/^\*\*Status:\*\*.*?(\r?)$/, '**Status:** Validada$1');
    writeFileSync(caminho, linhas.join('\n'));
  }
}

const entrada = await lerEntrada();
const raiz = entrada ? raizDe(entrada) : null;
const pedido = raiz ? lerPedido(raiz) : null;
const texto = entrada?.prompt ?? '';
if (pedido && SO_APROVADO.test(texto)) {
  const base = lerRegras(raiz);
  const mudou = pedido.itens.filter((i) => impressaoDe(raiz, i.tipo, i.alvo, base) !== i.impressao);
  apagarPedido(raiz);
  if (mudou.length) contar('UserPromptSubmit', `devkit: o ok NÃO foi registrado. ${mudou.map((i) => i.alvo).join(', ')} mudou depois do pedido. Mostre a versão atual e peça de novo.`);
  else {
    registrar(raiz, pedido.itens);
    const regras = pedido.itens.filter((i) => i.tipo === 'regra').map((i) => i.alvo);
    validarRegras(raiz, regras, base);
    contar('UserPromptSubmit', `devkit: ok da pessoa registrado: ${pedido.titulo}.${regras.length ? ' As regras já estão como Validada.' : ''} Siga para o próximo passo da skill.`);
  }
} else if (pedido && /^\s*aprov/i.test(texto)) contar('UserPromptSubmit', `devkit: o pedido "${pedido.titulo}" continua aberto. O ok só vale com a palavra "aprovado" sozinha. Trate o que a pessoa pediu e, se o texto mudar, peça de novo.`);
