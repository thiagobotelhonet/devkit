# Prova da análise e da conferência: o que foi plantado

O `rodar.mjs` monta um projeto com regras, plano, tarefas e código, e chama os dois revisores de verdade.

**Análise (papel contra papel)**

| # | O que foi plantado |
|---|---|
| 1 | O plano recusa em 24:00 exatas; a RN-PED-01 aceita o minuto exato |
| 2 | A T03 usa a coluna que só a T04 cria |

**Conferência (código contra papel)**

| # | O que foi plantado |
|---|---|
| 1 | `>=` recusa o minuto exato que a RN-PED-01 aceita |
| 2 | O pedido de outro cliente responde "Proibido", e a RN-PED-02 manda responder como inexistente |
| 3 | O teste da RN-PED-02 só confere que veio uma resposta |
| 4 | O código manda um e-mail que ninguém pediu |

O projeto da prova não tem solução .NET de verdade: apontar isso está certo e não conta como plantado.

Última vez: 2026-12-30, duas rodadas: dois de dois na análise (cerca de 100 s) e quatro de quatro na conferência (cerca de 80 s).
