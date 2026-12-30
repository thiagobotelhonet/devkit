---
name: devkit-entrega
description: Fecha a entrega - revisão de código, segurança quando o assunto é sensível e QA no navegador ao mesmo tempo, uma correção só, e a PR com o ok da pessoa. Use depois da /devkit-conferencia ou de uma correção pequena pronta. Não use para começar uma funcionalidade nem para publicar em produção.
argument-hint: "(sem argumento: usa a entrega do branch)"
---

# Entrega

Do código pronto à PR aberta. Uma rodada de revisão, uma correção, uma olhada no corrigido.

1. **Tamanho.** `node .devkit/scripts/entrega.mjs tamanho` mede pelo que mudou. Depois, `entrega.mjs marco revisao inicio`.
2. **Tudo ao mesmo tempo,** sobre o mesmo commit:

   | Tamanho | O que roda |
   |---|---|
   | pequena | `/code-review low`; `/devkit-qa` só na tela mexida, se mexeu em tela |
   | normal | `/code-review medium` e `/devkit-qa` |
   | sensível | `/code-review high`, `/security-review` e `/devkit-qa` |

   Sem `--fix`: a correção é uma só, no passo 4. Nunca `ultra`, que é pago. Entrega sem tela não tem QA.
   Se existir `docs/padroes/seguranca.md`, passe à `/security-review` as seções dele que a mudança toca.
   A `/security-review` precisa saber qual é a base no remoto: se ela reclamar de `origin/HEAD`, rode `git remote set-head origin -a`. Sem remoto, um subagente faz a mesma revisão, só leitura, sobre `git diff <base>...HEAD`.
3. **Junte os achados** e confirme cada um no código. Defeito de verdade: corrige. Gosto ou melhoria fora do combinado: diga à pessoa em uma linha e não mexa.
4. **Corrija de uma vez.** Cada defeito ganha primeiro o teste que o mostra e uma linha em `## Correções`. Rode a suíte inteira.
5. **Olhe só o corrigido:** o diff da correção e o cenário do QA que falhou. Não recomece a revisão.
6. **Limite.** Passou do tempo que o `marco` mostra, ou a correção abriu outro defeito: pare e mostre à pessoa o que está pronto, o que falta e a sua recomendação. `entrega.mjs marco revisao fim <número de defeitos>`.
7. **Lição.** Para cada defeito, pergunte qual etapa deveria ter pego. Se a mesma falha pode voltar, `node .devkit/scripts/licao.mjs propor <etapa> "<o que escapou>" "<o que conferir>"` e pergunte à pessoa se entra.
8. **Peça a PR.** Mostre em linguagem simples o que muda para quem usa, o que foi testado, o que a revisão achou e o que ficou de fora. Com tudo no commit, `node .devkit/scripts/aprovacao.mjs pedir pr`, e a pessoa digita só `aprovado`. Os avisos que ele der (teste apagado, teste pulado) você mostra antes.
9. **Depois do ok,** faça o commit do `docs/aprovacoes.jsonl`, suba o branch e abra a PR (`gh pr create`), com o que muda, os códigos das regras, como testar e `Closes #<issue>`. O merge é da pessoa.

Mudou qualquer arquivo depois do ok: a trava barra a PR, e o pedido é refeito.
