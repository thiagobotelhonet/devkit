---
name: devkit-implementar
description: Constrói as tarefas aprovadas, uma por commit, com o teste escrito antes e visto falhando. Use depois da /devkit-tarefas, para continuar uma entrega parada, ou para uma correção pequena (texto, layout, erro que não muda regra). Não use para funcionalidade sem plano e tarefas aprovados.
argument-hint: "[T01 | descrição da correção pequena]"
---

# Implementar

`node .devkit/scripts/entrega.mjs estado` diz onde a entrega está. A trava não deixa mexer no código sem o ok do plano e das tarefas. Se ela barrar, siga a etapa que ela indicar e não procure outro caminho.

## Antes

`entrega.mjs marco implementacao inicio`. Leia as tarefas, o "Onde parei", o plano, as regras, o esboço, `docs/constitution.md` e as lições (`licao.mjs para implementar`).

## Cada tarefa

1. **Teste primeiro.** Escreva o teste do cenário da regra, com o código dela no nome (`RN-PED-01` no front, `RN_PED_01` no C#). Rode e veja falhar pelo motivo certo. Teste que já nasce passando não prova nada: descubra por quê.
2. **Código.** O mínimo para passar, no jeito do que já existe em volta.
3. **Rode** os testes da parte mexida, com lint e tipos.
4. **Marque** `[x]`, atualize o "Onde parei" (próximo passo, o que já tentou e não deu certo, o que está em aberto) e faça **um commit** com o código da tarefa na mensagem.

Tarefas `[P]` vizinhas podem ir para subagentes ao mesmo tempo, cada um com seus arquivos.

## Sempre

- Teste não se apaga, não se pula e não se afrouxa para passar. Teste errado: mostre à pessoa a regra e o motivo, antes de mudar.
- **Dúvida de negócio para a tarefa.** Pergunte à pessoa e leve a resposta para a `/devkit-regras`. Não escolha por ela nem deixe comentário no código.
- O plano não funciona na prática: pare, diga o que descobriu e proponha a mudança. Plano mudado pede novo ok.
- Falhou duas vezes do mesmo jeito: não tente a terceira igual. Ache a causa ou anote em "Já tentei" e mostre à pessoa.
- Nada que nenhuma tarefa pediu.

## No fim

Rode a suíte inteira uma vez, em paralelo onde der, `entrega.mjs marco implementacao fim`, e siga para a `/devkit-conferencia`.

## Correção pequena

Texto, layout ou erro sem mudar regra: `entrega.mjs pequena "<título>"`, sem plano nem tarefas. Erro ganha primeiro o teste que o reproduz. Depois vai direto para a `/devkit-entrega`. Se crescer ou tocar em login, dinheiro, dado pessoal ou banco, a trava avisa, e o caminho passa a ser a `/devkit-plano`.
