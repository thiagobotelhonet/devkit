---
name: devkit-analise
description: Confere se regras, plano, esboço e tarefas batem entre si antes de começar o código. Roda sozinha no fim da /devkit-tarefas e pode ser chamada quando a pessoa quiser conferir a papelada de uma entrega. Só lê. Não use para revisar código.
argument-hint: "(sem argumento: usa a entrega do branch)"
---

# Análise

Acha a contradição no papel, onde custa minutos, e não no código. Só lê.

1. **O exato, por script:** `node .devkit/scripts/mapa.mjs checar`, `entrega.mjs checar plano` e `entrega.mjs checar tarefas`.
2. **O que precisa de leitura:** chame o subagente `devkit-analise` só com a pasta da entrega e os códigos das regras. Quem confere não escreveu, então não conte a sua opinião.
3. **Trate o que voltar.** Abra o trecho de cada achado e veja se ele se sustenta. O que não se sustentar, descarte dizendo por quê.
   - CRÍTICO impede a aprovação. Se a correção cabe nas tarefas, corrija. Se mexe no plano aprovado ou numa regra, leve à pessoa.
   - MENOR você corrige junto, se for barato, ou só relata.
4. Se corrigiu algo, rode os scripts de novo. O subagente roda uma vez: chame de novo só se um CRÍTICO mudou o plano, e no máximo uma vez. O que ainda sobrar vai para a pessoa, com a sua recomendação.
5. Diga em uma linha: "Análise: N críticos (resolvidos), N menores."

Chamada avulsa: pare no relatório e não corrija nada sem pedido.
