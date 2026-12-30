// Pede o ok da pessoa. Este script só abre o pedido: quem registra o ok é o hook, quando a pessoa digita "aprovado".
import { aprovada, gravarPedido, impressaoDe, lerLivro, lerPedido } from './lib/aprovacoes.mjs';
import { conferirPlano, conferirTarefas, entregaAtual, lerPlano, lerTarefas, medir, mudancas, pontoDePartida, testesEnfraquecidos, testesPorRegra } from './lib/entrega.mjs';
import { CAMINHOS, Falta, git, lerConfig, rodar } from './lib/projeto.mjs';
import { idsDe, lerRegras, travasDaRegra } from './lib/regras.mjs';
import { lerMarcos } from './lib/marcos.mjs';

const USO = `Uso: node .devkit/scripts/aprovacao.mjs <comando>
  pedir regras <RN...>   pede a validação das regras
  pedir plano            pede a aprovação do plano da entrega (e do esboço)
  pedir tarefas          pede a aprovação das tarefas
  pedir pr               pede o ok para abrir a PR
  ver                    o pedido aberto e o que já vale na entrega atual`;

const parar = (titulo, problemas) => {
  if (problemas.length) throw new Falta(`${titulo}\n${problemas.map((p) => `- ${p}`).join('\n')}`);
};

function conferirRegras(base, ids) {
  const problemas = [];
  for (const id of ids) {
    const r = base.regras.get(id);
    if (!r) problemas.push(`${id} não existe`);
    else {
      if (r.status !== 'Rascunho') problemas.push(`${id} está ${r.status}: só Rascunho se valida`);
      for (const t of travasDaRegra(base, id, 'validar')) problemas.push(`${id} tem ${t.tipo} aberto (${t.id}): a pessoa decide antes`);
      for (const { tipo, para } of r.ligacoes) if (tipo === 'depende' && base.regras.get(para)?.status !== 'Validada' && !ids.includes(para)) problemas.push(`${id} depende de ${para}, que não está Validada: valide as duas juntas`);
    }
  }
  const documentos = new Set(ids.map((id) => base.regras.get(id)?.documento));
  for (const p of base.problemas) if (documentos.has(p.documento)) problemas.push(`${p.documento}: ${p.mensagem}`);
  return problemas;
}

function conferirPr(raiz, entrega, config, base) {
  const problemas = [];
  const alterados = git(raiz, ['status', '--porcelain'])?.split('\n').filter((l) => l && !l.endsWith(CAMINHOS.livro)) ?? [];
  if (alterados.length) problemas.push(`há ${alterados.length} arquivo(s) fora do commit`);
  const mudou = mudancas(raiz, pontoDePartida(raiz, config.branchBase));
  if (!mudou.length) problemas.push('nada mudou neste branch');
  const marcos = lerMarcos(raiz, entrega);
  const fechou = (nome) => marcos.some((m) => m.etapa === nome && m.fim);
  if (entrega.tipo === 'entrega') {
    const tarefas = lerTarefas(raiz, entrega.pasta);
    const plano = lerPlano(raiz, entrega.pasta);
    if (!tarefas || !plano) return ['a entrega não tem plano ou tarefas'];
    for (const t of [...tarefas.tarefas, ...tarefas.correcoes]) if (!t.pronta) problemas.push(`${t.id} não está pronta`);
    const testes = testesPorRegra(raiz, config, plano.regras.map((r) => r.id));
    for (const r of plano.regras) {
      if (/^sim/i.test(r.api) && !testes.get(r.id).api.length) problemas.push(`${r.id} sem teste na API`);
      if (/^sim/i.test(r.tela) && !testes.get(r.id).tela.length) problemas.push(`${r.id} sem teste de tela`);
    }
    if (!fechou('conferencia')) problemas.push('a /devkit-conferencia não rodou até o fim');
    if (plano.esboco === 'esboco.html' && !fechou('qa')) problemas.push('a /devkit-qa não rodou até o fim');
  }
  if (!fechou('revisao')) problemas.push('a revisão não rodou até o fim');
  return problemas;
}

await rodar(
  {
    pedir(raiz, [tipo, ...args]) {
      const base = lerRegras(raiz);
      const config = lerConfig(raiz);
      const entrega = entregaAtual(raiz);
      const avisos = [];
      let itens;
      let titulo;
      if (tipo === 'regras') {
        const ids = idsDe(args.join(' '));
        if (!ids.length) throw new Falta('Diga as regras: pedir regras RN-PED-07 RN-PED-08');
        parar('Estas regras ainda não podem ser validadas:', conferirRegras(base, ids));
        itens = ids.map((id) => ({ tipo: 'regra', alvo: id, impressao: base.regras.get(id).impressao }));
        titulo = `validar ${ids.join(', ')}`;
      } else if (tipo === 'plano' || tipo === 'tarefas') {
        if (entrega.tipo !== 'entrega') throw new Falta(`O branch atual (${entrega.branch}) não é de uma entrega: crie com entrega.mjs nova "<título>".`);
        parar('O plano ainda não passa:', conferirPlano(raiz, entrega.pasta, base));
        if (tipo === 'tarefas') {
          if (!aprovada(lerLivro(raiz), 'plano', entrega.nome, impressaoDe(raiz, 'plano', entrega.nome, base))) throw new Falta('O plano não está aprovado, ou mudou depois do ok: peça o plano primeiro.');
          parar('As tarefas ainda não passam:', conferirTarefas(raiz, entrega.pasta));
        }
        itens = [{ tipo, alvo: entrega.nome, impressao: impressaoDe(raiz, tipo, entrega.nome, base) }];
        titulo = `${tipo === 'plano' ? 'aprovar o plano' : 'aprovar as tarefas'} de ${entrega.nome}`;
      } else if (tipo === 'pr') {
        if (!entrega.tipo) throw new Falta(`O branch atual (${entrega.branch}) não é de uma entrega nem de um ajuste.`);
        parar('A PR ainda não pode ser pedida:', conferirPr(raiz, entrega, config, base));
        const mudou = mudancas(raiz, pontoDePartida(raiz, config.branchBase));
        avisos.push(...testesEnfraquecidos(mudou));
        const { tamanho, motivos } = medir(raiz, config, mudou);
        if (entrega.tipo === 'ajuste' && tamanho !== 'pequena') throw new Falta(`O ajuste deixou de ser pequeno:\n${motivos.map((m) => `- ${m}`).join('\n')}`);
        itens = [{ tipo: 'pr', alvo: entrega.nome, impressao: impressaoDe(raiz, 'pr', entrega.nome, base) }];
        titulo = `abrir a PR de ${entrega.nome}`;
      } else throw new Falta(USO);
      gravarPedido(raiz, { titulo, itens, quando: new Date().toISOString() });
      return { pedido: titulo, avisos, digaAPessoa: 'Para aprovar, digite só: aprovado' };
    },
    ver(raiz) {
      const base = lerRegras(raiz);
      const livro = lerLivro(raiz);
      const entrega = entregaAtual(raiz);
      const vale = (tipo) => aprovada(livro, tipo, entrega.nome, impressaoDe(raiz, tipo, entrega.nome, base));
      return { pedidoAberto: lerPedido(raiz)?.titulo ?? null, entrega: entrega.nome, plano: entrega.tipo === 'entrega' ? vale('plano') : null, tarefas: entrega.tipo === 'entrega' ? vale('tarefas') : null, pr: entrega.tipo ? vale('pr') : null };
    },
  },
  USO,
);
