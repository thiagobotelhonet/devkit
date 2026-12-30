---
name: devkit-plano
description: Transforma regras validadas num plano técnico de uma página, com os testes previstos, e pede a aprovação da pessoa. Use depois da /devkit-regras, antes de qualquer código. Não use para regra ainda em Rascunho, para dividir em tarefas nem para correção pequena de texto, layout ou erro que não muda regra.
argument-hint: "<códigos RN ou nome da funcionalidade>"
---

# Plano

Diz como as regras validadas viram sistema, numa página. A pessoa aprova o plano e o esboço da tela juntos. Aqui não se escreve código.

## Passos

1. **Comece a entrega** com `node .devkit/scripts/entrega.mjs nova "<título>"`: cria o branch, a pasta em `docs/entregas/` e o modelo do plano. Se a entrega já existe, `entrega.mjs estado` diz onde ela está. Depois, `entrega.mjs marco plano inicio`.
2. **Leia** as regras inteiras, `docs/constitution.md`, as lições (`node .devkit/scripts/licao.mjs para plano`) e o código que vai mudar. O plano se apoia no que existe: abra os arquivos antes de citar.
3. **Tire as dúvidas técnicas** de uma vez só, numa lista curta, cada uma com a recomendação e o porquê. Só pergunte o que muda o plano; o resto decida e registre em Decisões. Dúvida de negócio não se resolve aqui: volta para a `/devkit-regras`.
4. **Escreva** o `plano.md`:
   - A regra entra só pelo código. Copiar o texto cria duas versões da mesma regra.
   - Na tabela, `sim` quer dizer teste automático com o código da regra no nome. `não: <motivo>` quando não se testa ali.
   - API: cada rota com o que envia e o que recebe, o tipo de cada campo (dinheiro, data) e as recusas. É com isso que a tela e a API andam ao mesmo tempo.
   - **Cadastro** (lista, novo, detalhes, editar, excluir): sai do gerador do projeto, quando houver, com telas e testes. Escreva em Decisões o nome em inglês, o módulo e o grupo do menu, e detalhe só os campos e o que foge do padrão (`docs/padroes/admin.md`, "Cadastro novo").
   - Campo com limite ou caractere fora do padrão do projeto (`docs/padroes`): diga em Dados. O que copia uma tela que já existe: abra o código dela e diga o que muda.
   - Decisões: o que escolheu, por quê, e o que descartou. Uma linha cada.
   - Riscos: o que pode dar errado de verdade nesta entrega e como você vai perceber. Mais uma pergunta: quem ganharia algo burlando isto, e como? Se existir `docs/padroes/seguranca.md`, a tabela do topo diz que partes ler.
   - Como validar: os passos que a pessoa faz na tela para ver funcionando.
   - Seção sem mudança leva "Não muda". Não invente conteúdo para preencher.
   - Regra que não cabe numa entrega de poucos dias: proponha dividir e diga o que fica em Fora.
5. **Tela nova ou bem alterada:** chame a `/devkit-design` para o esboço. Cadastro no padrão leva só o esboço do formulário e dos detalhes. Sem mudança de tela, `**Esboço:** não: <motivo>`.
6. **Confira** com `entrega.mjs checar plano` e corrija até passar.
7. **Mostre** em linguagem simples: o que muda para quem usa, as decisões que têm custo, os riscos e o endereço do esboço. Rode `node .devkit/scripts/aprovacao.mjs pedir plano` e diga: para aprovar, digite só `aprovado`.
8. **Depois do ok,** `entrega.mjs marco plano fim` e siga para a `/devkit-tarefas`.

Se uma regra citada, o plano ou o esboço mudar depois, o ok cai sozinho: mostre só a diferença e peça de novo.
