---
name: devkit-tarefas
description: Divide o plano aprovado em tarefas pequenas, em ordem, ligadas às regras e com teste, passa pela análise e pede a aprovação; depois cria uma issue com a lista. Use depois da /devkit-plano. Não use sem plano aprovado.
argument-hint: "(sem argumento: usa a entrega do branch)"
---

# Tarefas

A lista do que construir, na ordem, em `tarefas.md`. É por ela que outra sessão continua o trabalho sem perguntar.

## Passos

1. `node .devkit/scripts/entrega.mjs marco tarefas inicio`. Leia o plano, as regras, o esboço, o código e as lições (`licao.mjs para tarefas`).
2. **Escreva** uma tarefa por linha:

   ```
   - [ ] T01 [técnica] Coluna "cancelado em", rota de cancelar ainda sem a regra e contrato do painel
   - [ ] T02 RN-PED-01 Cancelar dentro do prazo pela API + teste (depois de T01)
   - [ ] T03 RN-PED-01 Botão Cancelar na tela do pedido + teste (depois de T01)
   - [ ] T04 RN-PED-01 Cancelar no navegador + teste (depois de T02, T03)
   ```

   - Cada tarefa termina com o sistema funcionando e vira um commit. A que não cabe numa frase são duas.
   - Tarefa que mexe com regra tem o código dela e `+ teste`. As outras levam `[técnica]`.
   - **API e tela andam ao mesmo tempo.** A primeira tarefa deixa prontos o módulo, as rotas com os formatos de pedido e resposta, ainda sem a regra, e o contrato do painel. Dali, tarefa da API só depende de tarefa da API, e tarefa da tela, só de tarefa da tela, que testa com a simulação. O teste no navegador fecha as duas frentes.
   - **Cadastro:** a T01 `[técnica]` roda o gerador do projeto, quando houver, e já entrega a API, as telas e os testes do padrão. Depois, uma tarefa por campo ou regra que foge dele, e a última `[técnica]` faz a migração e o contrato, com os campos prontos. Não crie tarefa para o que o gerador traz.
   - `[P]` só quando as vizinhas `[P]` não mexem nos mesmos arquivos.
   - Primeiro o que prova o risco maior do plano. Regra P1 antes de P2.
   - Só o que o plano pede. Arrumação de código alheio não entra.
3. **Confira** com `entrega.mjs checar tarefas` e corrija até passar.
4. **Chame a `/devkit-analise`.** Crítico se resolve antes de mostrar.
5. **Mostre** a lista, o que a análise achou e rode `node .devkit/scripts/aprovacao.mjs pedir tarefas`. Para aprovar, a pessoa digita só `aprovado`.
6. **Depois do ok:** `entrega.mjs marco tarefas fim`; crie **uma** issue para a funcionalidade inteira, com a lista dentro (`gh issue create`), e escreva o número em `**Issue:**`. Sem `gh` ou sem repositório, deixe "a criar" e avise. Faça o commit do plano e das tarefas e siga para a `/devkit-implementar`.

Marcar tarefa pronta, atualizar o "Onde parei" e acrescentar correções não derruba o ok. Mudar, tirar ou incluir tarefa derruba.
