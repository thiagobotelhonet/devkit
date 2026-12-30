# Padrões das telas

Como toda tela do painel se organiza e se comporta. Para quem desenha, planeja e constrói. O código está em [admin.md](admin.md), e as cores e o tom, em `docs/design/identidade.md`. Os códigos entre parênteses estão no [índice](indice.md).

O mesmo problema tem a mesma solução em todo o sistema. Tela que foge daqui diz por quê no plano.

## Que tela usar

| O que a pessoa faz | Tela |
|---|---|
| cuida de uma coleção (clientes, produtos) | cadastro: lista, novo, detalhes e editar, cada um com o seu endereço |
| preenche até três campos, sem precisar ver mais nada | janela, em cima da lista |
| confirma algo que não se desfaz | confirmação, dizendo o que vai acontecer |
| escolhe opções do sistema | página com um bloco por assunto, cada um com o seu Salvar |

O cadastro inteiro já nasce pronto do gerador. Não se desenha nem se escreve de novo.

## Menu, topo e caminho

- Grupo com nome de assunto ("Cadastros", "Vendas"), na ordem do dia a dia. O trabalho vem antes da administração.
- Submenu só com três telas ou mais do mesmo assunto. Nunca um dentro do outro.
- O topo mostra o título e o caminho: `Cadastros › Clientes › Novo`. O título é o nome da tela, sem repetir o do sistema.
- Tela aberta a partir de outra começa com **Voltar**, à esquerda, sempre no mesmo lugar. Ele devolve a pessoa para onde ela estava, com a busca e os filtros.

## Lista

De cima para baixo: a ação principal ("Novo cliente") à direita; busca, filtros e colunas; a tabela; o total e as páginas.

- A primeira coluna é o nome, e ele abre os detalhes. Até seis colunas: o resto fica nos detalhes.
- Busca acha parte do texto, sem diferenciar acento nem maiúscula. O campo diz onde procura: "Buscar por nome".
- Filtro fica no painel **Filtros**, que mostra quantos estão ligados e tem Limpar. Filtro que ninguém pediu não entra.
- Busca, filtros, ordem e página ficam no endereço: atualizar ou mandar o link abre a mesma lista.
- Mudar a busca ou o filtro volta à página 1. Página que não existe mais leva à última.
- Vazia são dois casos, com saídas diferentes (TAB-12): nada cadastrado convida a cadastrar; nada encontrado oferece limpar.
- As ações da linha são no máximo três, em ícone com balão. Passou disso, vão para os detalhes.

## Detalhes

- Os mesmos campos do formulário, na mesma ordem e nos mesmos blocos (DET-01).
- Campo vazio mostra um traço, para ninguém achar que faltou carregar.
- **Editar** é a ação principal. **Excluir** fica ao lado, discreto.
- O que é de outro assunto (os pedidos do cliente) é outro bloco, com carregamento e erro próprios: um que falha não derruba a tela.
- Registro que não existe, foi excluído ou é de quem não pode ver dá a mesma resposta: "não encontrado", com o link para a lista.

## Formulário

- Um bloco por assunto, com título. Dentro dele, do mais importante para o menos. Um campo por linha, salvo os curtos que se leem juntos (cidade e estado).
- Rótulo em cima, sempre à vista. Texto de exemplo dentro do campo não substitui o rótulo.
- Obrigatório leva asterisco. Se quase tudo é obrigatório, reveja o que é preciso de verdade.
- O tamanho do campo mostra o tamanho do que se digita. Dinheiro usa `AppMoneyInput`; data, `AppDatePicker`.
- No fim, à direita: Cancelar e Salvar. Salvar nunca fica apagado por faltar campo: a pessoa clica e vê o que falta.
- O erro aparece embaixo do campo, diz como resolver e leva o cursor até ele. O que foi digitado nunca se perde.
- Salvar sem mudar nada só avisa.
- Depois de salvar, a pessoa vai para os detalhes e vê o que gravou.
- Sair com mudança não salva pergunta antes.
- Duas pessoas editando o mesmo registro: a segunda é avisada, nada é gravado por cima, e ela escolhe carregar o dado atual.

## Excluir e outras ações sérias

- A pergunta diz o nome: "Excluir Ana Lima?". Embaixo, o que acontece, numa frase.
- O botão repete o verbo: "Excluir", nunca "Sim" ou "OK".
- Enquanto grava, a janela não fecha. Se falhar, o motivo aparece nela.
- Desativar é para o que deixa de ser usado e continua no histórico. Excluir é para o que foi cadastrado por engano.

## Mensagens

| Situação | Como |
|---|---|
| deu certo | aviso curto que some sozinho: "Cliente criado." |
| falta ou erro num campo | embaixo do campo: "Informe o nome." |
| a ação foi recusada ou falhou | no lugar da ação, com o que houve e o que fazer |
| não carregou | no lugar do conteúdo, com "Tentar novamente" |

Frase inteira, no vocabulário do negócio, sem código nem termo técnico. Sem "Ops", sem exclamação e sem culpar quem usa.

## Espera

- O carregamento tem o formato da tela que vem (CMP-09), e nada muda de lugar quando o dado chega.
- Ao trocar de página ou de filtro, a lista anterior fica até a nova chegar.
- Um segundo clique não grava duas vezes.

## Aparência

- Fundo cinza e blocos brancos. Tudo o que se lê ou se preenche está num bloco. Nunca um bloco dentro de outro.
- Uma ação principal por tela, a única com a cor cheia.
- Situação é etiqueta com ícone e palavra: a cor só ajuda.
- Número e dinheiro à direita, com a unidade. Data como 30/12/2026.
- Poucos tamanhos de letra: título da tela, título do bloco, texto e apoio.
- Ícone repete o que a palavra diz. Sozinho, só nas ações da linha e com nome no balão.

## Celular

- Tudo o que se faz no computador se faz em 390 px, sem rolar para o lado.
- A tabela mostra o nome, a situação e as ações, sem rolar. As outras colunas levam `wideOnly` e continuam nos detalhes.

## Antes de dar por pronta

1. Vazia, carregando, com erro e com muito dado.
2. Nome de 200 letras e valor de sete dígitos.
3. Só pelo teclado, do começo ao fim.
4. Tema claro e escuro, computador e celular.
5. Quem não tem o perfil: não vê no menu e não entra pelo endereço.
