# Casos por tipo de regra

Ache o tipo da regra e leia só a seção dele. Uma regra pode ter mais de um tipo. O caso entra nas Bordas quando muda o resultado; o que a regra não responde vira pergunta. "Cliente", aqui, é a empresa que usa o sistema.

1. Campo: obrigatório, tamanho, formato e valores permitidos
2. Combinação de campos
3. Valor que não pode repetir
4. Permissão e acesso
5. Aprovação e alçada
6. Status e ciclo de vida
7. Exclusão, inativação e arquivamento
8. Cálculo
9. Data, prazo e horário
10. Vigência e período
11. Lista, busca, filtro, ordem e paginação
12. Itens dentro de um registro
13. Escolha de outro registro
14. Serviço externo
15. Edição simultânea e ação repetida
16. Notificação
17. Limite e cota
18. Valor inicial e padrão
19. Ação em lote
20. Importação
21. Exportação e relatório
22. Anexo

## 1. Campo: obrigatório, tamanho, formato e valores permitidos

**Casos mínimos**
- Vazio, e só com espaços.
- Mínimo − 1, mínimo, máximo e máximo + 1, com valores literais.
- Espaços no começo e no fim, e espaços seguidos no meio, quando mudam o tamanho ou a comparação.
- Um valor inválido para cada motivo de recusa (dígito verificador errado, letra em campo de número, data inexistente como 31/02).
- Com e sem máscara, quando o campo tem máscara (CPF, CNPJ, CEP, telefone).
- Número: vírgula ou ponto, casas a mais, zero à esquerda, negativo.
- Valor fora da lista, quando os valores são uma lista fechada.
- Campo que não muda depois de criado: tentativa de mudar.

**Perguntas**
- Espaços contam no tamanho? O valor é gravado como digitado ou ajustado (espaços, maiúsculas)?
- O campo para de aceitar no máximo, ou aceita e recusa ao salvar?
- Que caracteres são aceitos (acento, emoji, quebra de linha)? Quebra de linha conta como quantos caracteres?
- Em número, casas a mais são recusadas ou arredondadas?
- Vários erros aparecem de uma vez ou só o primeiro?

## 2. Combinação de campos

Quando um campo depende de outro.

**Casos mínimos**
- Data final antes da inicial, e início igual ao fim.
- Mínimo maior que o máximo.
- Soma de percentuais diferente de 100%.
- Campo obrigatório só quando outro tem certo valor, e o que acontece com ele quando o outro muda.

**Perguntas**
- Quando o campo de que outro depende muda, o dependente é limpo, mantido ou recusado?

## 3. Valor que não pode repetir

**Casos mínimos**
- Igual a outro registro: recusa, com a mensagem.
- Diferente só em maiúscula, acento ou espaço: o que a regra decidiu.
- O valor diferente mais próximo (sem um hífen, um dígito a mais): aceita.
- Edição que mantém o próprio valor: grava. É onde esse tipo de regra costuma quebrar.
- Edição para o valor de outro registro: recusa.
- Valor de um registro excluído ou inativo: libera ou bloqueia, como a regra disser.
- Mesmo valor em outro cliente: aceito, se a unicidade for por cliente, e com a resposta de sempre.
- Duas pessoas gravando o mesmo valor ao mesmo tempo: um fica com o valor, o outro é recusado.
- Repetição pela combinação de dois campos, quando é essa a regra.

**Perguntas**
- Não repete dentro de quê: do cliente, do grupo, do sistema inteiro?
- Maiúscula, acento e espaço contam como diferença? Com máscara e sem conta como igual?
- Campo opcional: vários registros podem ficar com ele vazio?
- A mensagem mostra qual registro já tem o valor? Só se ele for do mesmo cliente. Quando a unicidade é do sistema inteiro, qual mensagem genérica usar?

## 4. Permissão e acesso

**Casos mínimos**
- Quem tem a permissão faz a ação.
- Quem não tem não vê a ação (ou a vê desabilitada, como o padrão disser), e o pedido por outro caminho é recusado.
- Quem só consulta vê os dados, com as ações desabilitadas, e a gravação é recusada.
- A pessoa de outro cliente recebe a mesma resposta de registro inexistente.
- A pessoa que perde a permissão com a tela aberta e tenta salvar.
- O último administrador: não pode ser excluído nem rebaixado, nem por ele mesmo.
- Pessoa inativa, e perfil de suporte de quem fornece o sistema, quando existem.
- Canais laterais respeitam a permissão: exportação, busca que completa sozinha, contagens, notificações.

**Perguntas**
- O que vê quem não pode: nada, a ação desabilitada ou uma mensagem?
- A permissão é por tela, por ação ou por registro?
- Pessoa com dois perfis, ou com acesso a mais de um cliente: as permissões somam ou vale a mais restrita?

## 5. Aprovação e alçada

**Casos mínimos**
- Quem aprova cada faixa de valor, com os valores exatamente nos limites das faixas.
- Quem pede não aprova o próprio pedido.
- Aprovador que perde o acesso com pedidos pendentes.
- Pedido alterado depois de aprovado: volta para aprovação ou não.

**Perguntas**
- Na falta do aprovador, quem aprova? Há prazo para aprovar?

## 6. Status e ciclo de vida

A tabela com todas as transições, permitidas e proibidas, é a regra "Transições de <registro>"; cada transição permitida é também uma regra própria, com o ID na seta do diagrama.

**Casos mínimos**
- O estado inicial e quem cria.
- Cada transição permitida, uma linha na tabela: estado de origem, ação, estado de destino, quem pode.
- Pelo menos uma transição proibida a partir de cada estado, com a mensagem.
- O estado final: nada sai dele, ou só a ação que a regra prevê.
- O efeito de cada transição: data gravada, notificação, o que fica bloqueado.
- Duas pessoas mudando o status do mesmo registro ao mesmo tempo, e a ação feita com a tela desatualizada (aprovar o que outra pessoa já cancelou).
- Transição automática por prazo: quando o sistema age e que atraso é aceitável.

**Perguntas**
- Dá para voltar a um estado anterior? Quem pode? O que acontece com as datas e os efeitos já gravados?
- Quem faz uma etapa pode fazer a seguinte no próprio registro (o técnico confirma o chamado que ele mesmo abriu)?
- O que acontece com o que estava em andamento quando o status muda?

## 7. Exclusão, inativação e arquivamento

**Casos mínimos**
- Confirmar e desistir da confirmação.
- O registro sai das listas, das buscas e das escolhas em outros cadastros.
- O que já usava o registro continua íntegro (pedidos antigos, histórico).
- Reativar: existe ou não existe, dito na regra.
- O nome ou documento do excluído: fica livre ou continua bloqueado.
- Excluir um registro em uso: bloqueia (com a mensagem e a contagem) ou deixa.
- Os registros que dependem dele (filhos): excluídos junto, mantidos ou bloqueiam a exclusão.
- Excluir a si mesmo, quando o registro é uma pessoa.

**Perguntas**
- Excluir apaga ou só esconde? O inativo aparece em algum filtro?
- Quem já usava o registro guarda uma cópia dos dados ou aponta para ele?

## 8. Cálculo

**Casos mínimos**
- Um exemplo completo com números, calculado à mão e não copiado do sistema: cada entrada, cada passo e o resultado, sempre em valor ("R$ 1.279,17"), nunca em fórmula.
- Arredondamento: quantas casas, a regra e um valor que cai no meio, com o esperado escrito (2,345 vira 2,35 com meio para cima, ou 2,34 com arredondamento bancário). Esse caso também pega erro de conta com ponto flutuante.
- Zero, o valor máximo, o negativo (permitido ou recusado) e a entrada vazia (diferente de zero).
- Divisão por zero, quando há divisão.
- Rateio: a soma das parcelas fecha com o total, e a diferença de centavo vai para uma parcela definida.
- A unidade de cada valor (R$, kg, m³, %, dias) e a ordem das operações (desconto antes ou depois do imposto).
- Quando uma entrada muda depois: o resultado gravado muda ou fica.

Use tabela de exemplos com uma coluna por entrada e uma pelo resultado esperado.

**Perguntas**
- Arredonda em cada passo ou só no fim?
- De onde vem cada valor de entrada, e qual vale se houver dois?
- O resultado fica gravado ou é recalculado a cada consulta?

## 9. Data, prazo e horário

**Casos mínimos**
- Exatamente no prazo, um dia (ou um minuto) antes e um depois. "Até 18h" inclui 18:00?
- O prazo que cai em fim de semana ou feriado, e o feriado cadastrado depois de o prazo ser calculado.
- A virada de mês e de ano, prazo em meses (31/01 mais 1 mês) e 29/02.
- O fuso horário, quando há pessoas ou unidades em fusos diferentes; campo só de data não muda de dia por causa do fuso.
- Prazo que pausa ou reinicia.
- Data no passado ou no futuro: permitida ou não.

**Perguntas**
- Dias corridos ou úteis? Que calendário de feriados, e quem o mantém?
- O prazo começa quando: na criação, no envio, no aceite?
- O horário é de quem: do servidor, do cliente, da pessoa?

## 10. Vigência e período

Tabelas de preço, contratos, configurações com data de início e fim.

**Casos mínimos**
- Períodos sobrepostos e períodos com lacuna.
- Vigência futura e retroativa.
- Fim em aberto.
- O valor que vale num cálculo: o vigente na data do fato ou na data do cálculo.

**Perguntas**
- Pode haver dois períodos vigentes ao mesmo tempo? Quem cria o período retroativo?

## 11. Lista, busca, filtro, ordem e paginação

**Casos mínimos**
- Lista vazia e busca sem resultado, cada uma com a sua mensagem.
- Busca sem acento e sem maiúscula; com e sem máscara, quando busca por documento; com espaço nas pontas.
- Busca por "%" ou "_" não traz tudo.
- A ordem padrão, o desempate entre dois registros iguais na ordem e onde ficam os vazios.
- A primeira página e o total; página além da última.
- Registro criado ou excluído enquanto a pessoa pagina.
- Registro excluído fora da lista.

**Perguntas**
- Busca por quais campos? Por trecho ou pelo começo?
- O filtro fica guardado ao voltar do detalhe?

## 12. Itens dentro de um registro

Itens de um pedido, endereços de um cliente, contatos de um fornecedor.

**Casos mínimos**
- Mínimo de itens (pelo menos 1?) e máximo.
- Item repetido dentro do mesmo registro.
- Remover o último item.
- A ordem dos itens, quando importa.
- O item removido some ao salvar o registro, sem confirmação própria, ou pede confirmação.

**Perguntas**
- O item tem vida própria (pode ser citado por outro cadastro) ou só existe dentro do registro?

## 13. Escolha de outro registro

Quando a regra usa um registro de outro cadastro (o cliente de um pedido, a categoria de um produto).

**Casos mínimos**
- A lista de escolha mostra só os registros válidos: do mesmo cliente, não excluídos, no status certo.
- O registro escolhido é excluído ou alterado depois: quem o usou guarda uma cópia dos dados ou passa a mostrar o novo valor.
- O registro excluído enquanto a pessoa preenchia o formulário: a gravação é recusada.
- Registro antigo que aponta para uma opção hoje inativa: ao editar, a opção aparece, mas não volta a ficar disponível para outra escolha.
- Registro de outro cliente enviado por outro caminho: recusado como inexistente.

## 14. Serviço externo

Consulta de CEP ou CNPJ, pagamento, envio de e-mail, integração com outro sistema.

**Casos mínimos**
- Encontrado ou bem-sucedido.
- Não encontrado ou recusado pelo serviço.
- Resposta parcial (CEP sem logradouro).
- Fora do ar ou demorando, com o tempo limite em segundos; a resposta que chega depois do tempo limite não sobrescreve o que a pessoa digitou.
- O serviço processou, mas a resposta se perdeu: como o sistema descobre o resultado.
- Resposta duplicada ou fora de ordem, quando o serviço avisa o sistema por conta própria.

**Perguntas**
- Sem o serviço, a ação continua ou para? A pessoa pode digitar à mão?
- O dado que veio do serviço pode ser editado?
- Quantas tentativas, com que intervalo, e quem é avisado quando todas falham?

## 15. Edição simultânea e ação repetida

**Casos mínimos**
- Duas pessoas editam o mesmo registro.
- Salvar um registro que outra pessoa excluiu.
- Agir sobre um registro cujo status mudou enquanto a tela estava aberta.
- Clique duplo ou reenvio não grava duas vezes.

**Perguntas**
- Quem perde a edição fica sabendo? O que digitou se perde?

## 16. Notificação

E-mail, aviso no sistema, mensagem.

**Casos mínimos**
- Quem recebe e quem não recebe; quem fez a ação também recebe?
- Destinatário sem e-mail, com e-mail inválido ou que perdeu o acesso.
- O evento que dispara e quando sai; os destinatários são definidos na hora do evento ou na do envio.
- O evento desfeito antes do envio.
- O conteúdo mínimo (assunto e texto exatos, quando fazem parte da regra), sem dado de outro cliente.
- Muitos eventos seguidos: um aviso por evento ou um resumo; não sai em duplicidade.
- O link aberto por quem perdeu o acesso ou não está logado.
- A falha no envio: tenta de novo, avisa alguém ou só registra.

**Perguntas**
- A pessoa pode desligar o aviso?

## 17. Limite e cota

**Casos mínimos**
- Abaixo do limite, exatamente no limite e acima dele, com a mensagem.
- O que conta para o limite (excluídos e pendentes contam?).
- O limite que diminui quando já há registros acima dele.
- Limite por período: quando zera e em que fuso.

**Perguntas**
- Ao chegar no limite, a ação é bloqueada ou só avisa?

## 18. Valor inicial e padrão

**Casos mínimos**
- O registro novo nasce com o valor padrão.
- O padrão que muda: o que acontece com os registros que já existem.
- O campo limpo volta ao padrão ou fica vazio.
- O valor preenchido sozinho que a pessoa editou: um novo cálculo sobrescreve ou não.

## 19. Ação em lote

Aplicar a mesma ação a vários registros de uma vez.

**Casos mínimos**
- Parte dos registros falha: grava os outros ou nenhum.
- O relatório diz o resultado de cada registro.
- A permissão é conferida em cada registro.

**Perguntas**
- Há limite de registros por lote?

## 20. Importação

**Casos mínimos**
- Arquivo vazio, com formato errado, sem cabeçalho, com colunas fora de ordem ou a mais, e com linhas em branco no fim.
- Codificação e separadores de planilha exportada pelo Excel (UTF-8 ou Windows-1252, ";" ou ",", decimal com vírgula), zero à esquerda perdido (CEP, CNPJ) e data como número.
- Linha inválida: para a importação inteira ou só pula a linha, com o relatório do que ficou de fora; o número da linha no relatório conta o cabeçalho?
- Repetido dentro do próprio arquivo e repetido com o que já está cadastrado.
- Cria ou atualiza o existente, e por qual chave; o mesmo arquivo importado duas vezes.
- Cada linha passa pelas mesmas regras e permissões do cadastro manual.
- Limite de linhas e de tamanho do arquivo.
- Importação demorada: a pessoa pode sair da tela? Como sabe que terminou? Duas importações ao mesmo tempo.

## 21. Exportação e relatório

**Casos mínimos**
- Respeita o filtro, a permissão e o isolamento por cliente.
- Os totais batem com a lista.
- Registros excluídos ficam de fora.
- Formato de número e data.
- Limite de linhas.

## 22. Anexo

**Casos mínimos**
- Tipo e tamanho permitidos, e o arquivo acima do limite.
- Arquivo vazio e nome repetido.
- Excluir o anexo: quem pode, e se o anexo de registro já fechado pode sair.
- Quem pode baixar.
