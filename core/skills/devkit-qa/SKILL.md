---
name: devkit-qa
description: Usa o sistema no navegador como uma pessoa usaria, só nos cenários do que mudou, e compara com o esboço aprovado. Roda dentro da /devkit-entrega, antes da PR, e pode ser chamada para testar uma tela. Leve de propósito. Não use para escrever a suíte de testes nem para conferir código.
argument-hint: "[tela ou códigos RN]"
---

# QA

Poucos minutos no navegador, no que mudou. O que os testes automáticos já provam não se repete aqui.

1. `node .devkit/scripts/entrega.mjs marco qa inicio`. Monte a lista, com até oito cenários: o caminho certo, o erro principal, quem não tem permissão, e o que o `licao.mjs para qa` mandar. A fonte são as regras e o "Como validar" do plano.
2. Use o sistema que já está no ar. Se não estiver, suba o ambiente local do projeto (`node scripts/ambiente.mjs subir`, quando houver). Nunca use ambiente de produção nem dado real de cliente.
3. Percorra a tela com o Playwright, num roteiro que clica e digita como a pessoa, pelo que ela vê (texto e rótulo). Junte tudo num roteiro só, com os cenários em paralelo. Tire imagem de cada tela, larga e no celular (390 px).
   Com a pasta `e2e/` no projeto, o roteiro é `e2e/qa/<entrega>.spec.ts`: rode `corepack pnpm qa` nela. Ele já abre com a sessão da administradora, nos dois tamanhos, e `e2e/apoio/` cria contas e entra com elas. As imagens vão para `artifacts/qa/`.
4. **Olhe as imagens** ao lado do `esboco.html`. Imagem em branco ou pela metade é achado ou foto tirada cedo: descubra qual. Procure o que teste nenhum pega: texto cortado, botão fora da tela, mensagem que não explica, espera sem sinal, erro no console, passo que confunde.
5. Responda curto: `N cenários, N falharam`, com a imagem, o que fez, o que esperava e o que aconteceu, só do que falhou.
6. `entrega.mjs marco qa fim <número de defeitos>`.

Defeito achado vira teste automático junto com a correção. O roteiro e as imagens ficam fora do git; sem a pasta `e2e/`, em `.devkit/saida/qa/`.

Não conseguiu abrir o sistema: diga isso, com o erro. QA que não rodou não conta como aprovado.
