// A entrega, da criação ao commit: cria, mostra o estado, confere o que é exato e segura o commit fora de hora.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { lerPedido } from './lib/aprovacoes.mjs';
import { branchAtual, conferirPlano, conferirTarefas, entregaAtual, lerPlano, lerTarefas, medir, mudancas, pastasDeEntrega, pontoDePartida, testesEnfraquecidos, testesPorRegra } from './lib/entrega.mjs';
import { ETAPAS, lerMarcos, marcar, minutos } from './lib/marcos.mjs';
import { CAMINHOS, Falta, git, lerConfig, rodar } from './lib/projeto.mjs';
import { lerRegras } from './lib/regras.mjs';
import { conferirCommit, podeCodar } from './lib/travas.mjs';

const USO = `Uso: node .devkit/scripts/entrega.mjs <comando>
  nova "<título>"            cria o branch entrega/NNN-titulo e a pasta em ${CAMINHOS.entregas}
  pequena "<título>"         cria o branch ajuste/titulo, para texto, layout ou erro que não muda regra
  estado                     onde a entrega está e o próximo passo
  checar plano|tarefas       a conferência exata do documento
  testes                     regras do plano sem teste, e testes apagados ou pulados
  diff                       grava o diff da entrega em ${CAMINHOS.saida}/entrega.diff, para quem confere ler
  tamanho                    pequena, normal ou sensível, pelo que mudou de verdade
  marco <etapa> inicio|fim [achados]   anota o tempo (${ETAPAS.join(', ')})
  pre-commit                 o que o hook do git roda`;

const paraNome = (titulo) => titulo.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50).replace(/-$/, '');

function criarBranch(raiz, config, branch) {
  if (git(raiz, ['rev-parse', '--verify', '-q', `refs/heads/${branch}`]) !== null) throw new Falta(`O branch ${branch} já existe: git switch ${branch}.`);
  const aqui = entregaAtual(raiz);
  if (aqui.tipo) throw new Falta(`Você está em ${aqui.branch}: volte para ${config.branchBase} antes de começar outra (git switch ${config.branchBase}).`);
  const sujo = (git(raiz, ['status', '--porcelain']) ?? '').split('\n').filter((l) => l && !/ docs\//.test(l));
  if (sujo.length) throw new Falta(`Há mudança fora do commit, além dos documentos: resolva antes de criar o branch.\n${sujo.slice(0, 10).join('\n')}`);
  // As regras recém-validadas, ainda fora do commit, vão junto para o branch novo.
  if (git(raiz, ['switch', '-q', '-c', branch]) === null) throw new Falta(`O git não criou o branch ${branch}.`);
  return branch;
}

const modeloDoPlano = (titulo) => `# Plano: ${titulo}

**Tipo:** [PREENCHER: normal ou sensível]
**Esboço:** [PREENCHER: esboco.html ou não: motivo]

<!-- Uma página. Regra entra só pelo código, sem copiar o texto dela. Seção sem mudança leva "Não muda". -->

## O que muda

## Regras e testes

<!-- "sim": terá teste automático com o código da regra no nome. "não: motivo": não se testa ali, e por quê. -->

| Regra | API | Tela |
|---|---|---|

## Dados

## API

## Telas e acesso

## Decisões

## Riscos

## Como validar

## Fora
`;

const modeloDasTarefas = (titulo) => `# Tarefas: ${titulo}

**Issue:** a criar

## Tarefas

<!--
  Uma por linha, na ordem de construir:
  - [ ] T01 [técnica] Criar a coluna "cancelado em"
  - [ ] T02 [P] RN-PED-07 Recusar depois de 24 horas + teste (depois de T01)
  [P]: pode andar junto com as outras [P] vizinhas, porque não mexe nos mesmos arquivos.
-->

## Correções

<!-- O que a conferência, a revisão e o QA acharem entra aqui, com C01, C02. Não derruba a aprovação. -->

- Nenhuma

## Onde parei

- Próximo passo: T01
- Já tentei: nada ainda
- Em aberto: nada
`;

function proximoPasso(raiz, entrega, config) {
  if (!entrega.tipo) return 'Nenhuma entrega neste branch: /devkit-regras para uma regra nova, /devkit-plano para uma regra validada.';
  const pode = podeCodar(raiz, config);
  if (entrega.tipo === 'ajuste') return pode.ok ? 'Correção pequena: /devkit-implementar e depois /devkit-entrega.' : pode.motivo;
  const tarefas = lerTarefas(raiz, entrega.pasta);
  if (!pode.ok) return pode.passo;
  const faltam = [...tarefas.tarefas, ...tarefas.correcoes].filter((t) => !t.pronta);
  if (faltam.length) return `/devkit-implementar, a partir de ${faltam[0].id}: ${faltam[0].titulo}`;
  const fechou = (nome) => lerMarcos(raiz, entrega).some((m) => m.etapa === nome && m.fim);
  return fechou('conferencia') ? '/devkit-entrega' : '/devkit-conferencia';
}

export function estado(raiz) {
  const config = lerConfig(raiz);
  const entrega = entregaAtual(raiz);
  const tarefas = entrega.pasta ? lerTarefas(raiz, entrega.pasta) : null;
  const todas = [...(tarefas?.tarefas ?? []), ...(tarefas?.correcoes ?? [])];
  const revisao = entrega.tipo ? lerMarcos(raiz, entrega).findLast((m) => m.etapa === 'revisao') : null;
  return {
    branch: entrega.branch,
    entrega: entrega.nome,
    pasta: entrega.pasta,
    titulo: entrega.pasta ? (lerPlano(raiz, entrega.pasta)?.titulo ?? null) : null,
    tarefas: todas.length ? `${todas.filter((t) => t.pronta).length} de ${todas.length} prontas` : null,
    ondeParei: tarefas?.ondeParei || null,
    pedidoAberto: lerPedido(raiz)?.titulo ?? null,
    revisaoPassouDoLimite: Boolean(revisao && !revisao.fim && minutos(revisao) > config.limiteDaRevisaoEmMinutos),
    proximo: proximoPasso(raiz, entrega, config),
    tempos: entrega.tipo ? lerMarcos(raiz, entrega).map((m) => ({ etapa: m.etapa, minutos: minutos(m), aberta: !m.fim, achados: m.achados ?? null })) : [],
  };
}

function exigirEntrega(raiz) {
  const entrega = entregaAtual(raiz);
  if (entrega.tipo !== 'entrega') throw new Falta(`O branch atual (${entrega.branch}) não é de uma entrega.`);
  return entrega;
}

await rodar(
  {
    nova(raiz, [titulo]) {
      const nome = paraNome(titulo ?? '');
      if (!nome) throw new Falta('Diga o título: nova "Cancelar pedido".');
      const numero = Math.max(0, ...pastasDeEntrega(raiz).map((n) => Number(n.slice(0, 3)))) + 1;
      const pasta = `${CAMINHOS.entregas}/${String(numero).padStart(3, '0')}-${nome}`;
      const branch = criarBranch(raiz, lerConfig(raiz), `entrega/${pasta.split('/').at(-1)}`);
      mkdirSync(join(raiz, pasta), { recursive: true });
      writeFileSync(join(raiz, pasta, 'plano.md'), modeloDoPlano(titulo.trim()));
      writeFileSync(join(raiz, pasta, 'tarefas.md'), modeloDasTarefas(titulo.trim()));
      return { branch, pasta, plano: `${pasta}/plano.md`, tarefas: `${pasta}/tarefas.md` };
    },
    pequena(raiz, [titulo]) {
      const nome = paraNome(titulo ?? '');
      if (!nome) throw new Falta('Diga o título: pequena "Corrigir texto do botão".');
      const config = lerConfig(raiz);
      return { branch: criarBranch(raiz, config, `ajuste/${nome}`), limite: config.pequena };
    },
    estado,
    checar(raiz, [oque]) {
      const { pasta } = exigirEntrega(raiz);
      if (oque !== 'plano' && oque !== 'tarefas') throw new Falta('Uso: checar plano|tarefas');
      const problemas = oque === 'plano' ? conferirPlano(raiz, pasta, lerRegras(raiz)) : conferirTarefas(raiz, pasta);
      return { reprovado: problemas.length > 0, problemas };
    },
    testes(raiz) {
      const config = lerConfig(raiz);
      const { pasta } = exigirEntrega(raiz);
      const plano = lerPlano(raiz, pasta);
      const achados = testesPorRegra(raiz, config, plano.regras.map((r) => r.id));
      const semTeste = plano.regras.flatMap((r) => [
        ...(/^sim/i.test(r.api) && !achados.get(r.id).api.length ? [`${r.id} na API`] : []),
        ...(/^sim/i.test(r.tela) && !achados.get(r.id).tela.length ? [`${r.id} na tela`] : []),
      ]);
      return { reprovado: semTeste.length > 0, semTeste, porRegra: Object.fromEntries(achados), enfraquecidos: testesEnfraquecidos(mudancas(raiz, pontoDePartida(raiz, config.branchBase))) };
    },
    diff(raiz) {
      const desde = pontoDePartida(raiz, lerConfig(raiz).branchBase) ?? 'HEAD';
      const arquivos = mudancas(raiz, desde);
      const novos = arquivos.filter((a) => a.estado === 'A').map((a) => a.caminho);
      const texto = git(raiz, ['-c', 'core.quotepath=false', 'diff', '--no-ext-diff', desde, '--', '.', ':(exclude)docs', ':(exclude)*lock*']) ?? '';
      const caminho = `${CAMINHOS.saida}/entrega.diff`;
      mkdirSync(join(raiz, CAMINHOS.saida), { recursive: true });
      writeFileSync(join(raiz, caminho), `${texto}\n`);
      // Arquivo novo ainda fora do git não aparece no diff: quem confere abre direto.
      return { diff: caminho, linhas: texto.split('\n').length, arquivos: arquivos.map((a) => a.caminho), novos };
    },
    tamanho(raiz) {
      return medir(raiz, lerConfig(raiz));
    },
    marco(raiz, [etapa, ponta, achados]) {
      const entrega = entregaAtual(raiz);
      if (!entrega.tipo) throw new Falta(`O branch atual (${entrega.branch}) não é de uma entrega nem de um ajuste.`);
      if (!ETAPAS.includes(etapa) || !['inicio', 'fim'].includes(ponta)) throw new Falta(`Uso: marco <${ETAPAS.join('|')}> inicio|fim [achados]`);
      const marcos = marcar(raiz, entrega, etapa, ponta, achados === undefined ? undefined : Number(achados));
      if (!marcos) throw new Falta(`A etapa ${etapa} não foi aberta: marco ${etapa} inicio.`);
      const m = marcos.findLast((x) => x.etapa === etapa);
      return { etapa, minutos: minutos(m), limite: etapa === 'revisao' ? lerConfig(raiz).limiteDaRevisaoEmMinutos : null };
    },
    'pre-commit'(raiz) {
      const problemas = conferirCommit(raiz, lerConfig(raiz));
      if (problemas.length) throw new Falta(`devkit: commit barrado.\n${problemas.map((p) => `- ${p}`).join('\n')}`);
      return { ok: true, branch: branchAtual(raiz) };
    },
  },
  USO,
);
