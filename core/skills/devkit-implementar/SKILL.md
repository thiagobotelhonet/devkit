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
3. **Rode** só os testes da pasta mexida, com lint e tipos: o módulo na API, a funcionalidade na tela. Mexeu em peça que outros usam, rode também os testes de quem usa. A suíte inteira roda uma vez, na conferência, e não a cada tarefa.
4. **Marque** `[x]`, atualize o "Onde parei" (próximo passo, o que já tentou e não deu certo, o que está em aberto) e faça **um commit** com o código da tarefa na mensagem.

## Cadastro gerado

O gerador do projeto (`docs/padroes/admin.md`, "Cadastro novo") já traz os testes do que é padrão. Ponha o código da regra na frente do nome de cada um e confira que ele prova o cenário dela. O que a regra diz diferente do padrão segue o caminho normal: teste falhando, depois código.

## Duas frentes

Quando as tarefas da tela não dependem das da API, passe a frente da tela inteira para um subagente, em segundo plano, e faça a da API enquanto isso. Ele recebe os códigos das tarefas e das regras, a pasta da entrega e este combinado:

- os passos acima, com um commit por tarefa, só dos arquivos dela: `git add <caminhos>` e `git commit -m "..." -- <caminhos>`;
- não mexe na pasta da outra frente nem no `tarefas.md`: quem marca as prontas é você, pelos commits;
- dúvida de negócio ou rota que não serve volta para você, com o que ele já fez.

Tarefas `[P]` vizinhas também podem ir para subagentes, cada um com seus arquivos.

## Sempre

- Teste não se apaga, não se pula e não se afrouxa para passar. Teste errado: mostre à pessoa a regra e o motivo, antes de mudar.
- **Dúvida de negócio para a tarefa.** Pergunte à pessoa e leve a resposta para a `/devkit-regras`. Não escolha por ela nem deixe comentário no código.
- O plano não funciona na prática: pare, diga o que descobriu e proponha a mudança. Plano mudado pede novo ok.
- Falhou duas vezes do mesmo jeito: não tente a terceira igual. Ache a causa ou anote em "Já tentei" e mostre à pessoa.
- Tocou num assunto da tabela de `docs/padroes/seguranca.md` (se existir): siga o "Ao criar" e escreva o teste do "Prova".
- Nada que nenhuma tarefa pediu.

## No fim

`entrega.mjs marco implementacao fim`, e siga para a `/devkit-conferencia`, que roda a suíte inteira enquanto o código é lido.

## Correção pequena

Texto, layout ou erro sem mudar regra: `entrega.mjs pequena "<título>"`, sem plano nem tarefas. Erro ganha primeiro o teste que o reproduz. Depois vai direto para a `/devkit-entrega`. Se crescer ou tocar em login, dinheiro, dado pessoal ou banco, a trava avisa, e o caminho passa a ser a `/devkit-plano`.
