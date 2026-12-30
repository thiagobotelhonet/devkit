---
name: devkit-conferencia
description: Confere se o código construído faz o que as regras, o plano e as tarefas pediram, e corrige o que faltar. Roda sozinha no fim da /devkit-implementar e pode ser chamada para saber se o sistema bate com as regras. Não use para caçar bug genérico (é a /code-review) nem para testar no navegador (é a /devkit-qa).
argument-hint: "[códigos RN, para conferir fora de uma entrega]"
---

# Conferência

O construído é o pedido? Uma passada, uma correção, uma nova olhada só no corrigido.

1. `node .devkit/scripts/entrega.mjs marco conferencia inicio`.
2. **O exato:** `entrega.mjs testes` mostra regra sem teste e teste apagado ou pulado; `licao.mjs para conferencia`, o que já escapou antes. Ponha a suíte inteira para rodar em segundo plano, as partes ao mesmo tempo, e siga: ela e a leitura andam juntas.
3. **A leitura:** `entrega.mjs diff` grava o diff num arquivo. Chame o subagente `devkit-conferencia` com a pasta, os códigos e o caminho do diff, sem a sua opinião.
4. **Confirme** cada achado no código, e o teste que falhou. Falso, descarte dizendo por quê.
5. **Corrija tudo de uma vez.** Cada correção vira uma linha em `## Correções` (`C01`), com teste quando mexe com regra.
   - **NINGUÉM PEDIU** não se apaga sozinho: pergunte se fica (e vira regra) ou sai.
   - Achado que é dúvida de negócio vai para a pessoa.
6. **Olhe de novo só o corrigido,** com o mesmo subagente e a lista do que mudou. Acabou aí. O que ainda sobrar vai para a pessoa, com a sua recomendação.
7. `entrega.mjs marco conferencia fim <número de achados reais>` e siga para a `/devkit-entrega`.

Chamada avulsa, sem entrega: só relate.
