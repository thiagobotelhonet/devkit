// Aprender com o erro: todo defeito que escapou diz qual etapa deveria ter pego e vira uma pergunta ou conferência nova.
// A proposta fica em docs/licoes.md; só a que a pessoa aceitou é lida pelas skills.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CAMINHOS, Falta, rodar, tabela } from './lib/projeto.mjs';

export const ETAPAS = ['regras', 'plano', 'design', 'tarefas', 'implementar', 'conferencia', 'entrega', 'qa'];
const USO = `Uso: node .devkit/scripts/licao.mjs <comando>
  propor <etapa> "<o que escapou>" "<o que conferir daqui para a frente>"
  aceitar <L-nn>      depois do sim da pessoa
  recusar <L-nn>
  para <etapa>        as lições aceitas que a etapa precisa conferir
Etapas: ${ETAPAS.join(', ')}`;

const CABECALHO = `# Lições

O defeito que escapou, a etapa que deveria ter pego e o que ela passou a conferir. As skills leem as aceitas.

| ID | Quando | Etapa | O que escapou | Conferir daqui para a frente | Situação |
|---|---|---|---|---|---|
`;

const ler = (raiz) => {
  const caminho = join(raiz, CAMINHOS.licoes);
  return existsSync(caminho) ? tabela(readFileSync(caminho, 'utf8')).linhas.map(([id, quando, etapa, escapou, conferir, situacao]) => ({ id, quando, etapa, escapou, conferir, situacao })) : [];
};
const celula = (t) => t.replace(/\s+/g, ' ').replaceAll('|', '/').trim();

function decidir(raiz, id, situacao) {
  const caminho = join(raiz, CAMINHOS.licoes);
  const licao = ler(raiz).find((l) => l.id === id);
  if (!licao) throw new Falta(`Não existe a lição ${id} em ${CAMINHOS.licoes}.`);
  const texto = readFileSync(caminho, 'utf8');
  writeFileSync(caminho, texto.split('\n').map((l) => (l.startsWith(`| ${id} |`) ? l.replace(/\|[^|]*\|\s*$/, `| ${situacao} |`) : l)).join('\n'));
  return { id, situacao };
}

await rodar(
  {
    propor(raiz, [etapa, escapou, conferir]) {
      if (!ETAPAS.includes(etapa) || !escapou || !conferir) throw new Falta(USO);
      const caminho = join(raiz, CAMINHOS.licoes);
      if (!existsSync(caminho)) {
        mkdirSync(dirname(caminho), { recursive: true });
        writeFileSync(caminho, CABECALHO);
      }
      const id = `L-${String(Math.max(0, ...ler(raiz).map((l) => Number(l.id.slice(2)))) + 1).padStart(2, '0')}`;
      const quando = new Date().toLocaleDateString('sv-SE');
      const final = readFileSync(caminho, 'utf8').endsWith('\n') ? '' : '\n';
      appendFileSync(caminho, `${final}| ${id} | ${quando} | ${etapa} | ${celula(escapou)} | ${celula(conferir)} | Proposta |\n`);
      return { id, situacao: 'Proposta', digaAPessoa: 'Pergunte se a conferência nova entra. Com o sim, rode aceitar.' };
    },
    aceitar: (raiz, [id]) => decidir(raiz, id, 'Aceita'),
    recusar: (raiz, [id]) => decidir(raiz, id, 'Recusada'),
    para(raiz, [etapa]) {
      if (!ETAPAS.includes(etapa)) throw new Falta(USO);
      return { etapa, conferir: ler(raiz).filter((l) => l.etapa === etapa && l.situacao === 'Aceita').map((l) => ({ id: l.id, conferir: l.conferir })) };
    },
  },
  USO,
);
