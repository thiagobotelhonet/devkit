# Regras prontas de cadastro

Para a tela que cuida de uma coleção: clientes, produtos, categorias. O projeto já cria tudo isto, igual em todo cadastro. Parta daqui: troque o nome, tire o que a pessoa não quer e pergunte só o que está no fim.

## O que todo cadastro já faz

Escreva cada linha como regra, com o texto e as mensagens de lá, adaptados ao nome e ao gênero:

| Regra | O que diz | Mensagens |
|---|---|---|
| Lista | Mostra nome, situação e data de criação, em ordem de nome, com 20 por página, e dá para trocar entre 10 e 50. A busca acha parte do nome sem diferenciar acento nem maiúscula. Filtra por situação e ordena por nome e data. | "Nenhum cliente cadastrado ainda." "Nada encontrado com essa busca e esses filtros." |
| Criar e editar | O nome é obrigatório e tem até 200 letras; espaço sobrando sai. A situação nasce Ativo. Depois de salvar, abre os detalhes. | "Cliente criado." "Cliente salvo." "Informe o nome." "Nada mudou: não há o que salvar." |
| Nome repetido | Dois nomes que só diferem em acento, maiúscula ou espaço são iguais, e o segundo é recusado. O nome de um excluído volta a ficar livre. | "Já existe um cliente com este nome." |
| Duas pessoas editando | Quem salva por último, com dado antigo, é recusado e pode carregar o atual. | "Outra pessoa alterou este cliente enquanto você editava, e nada foi gravado." |
| Excluir | Pede confirmação com o nome. Some das telas e das buscas, e o registro fica guardado com quem excluiu e quando. | "Excluir Ana Lima?" "Cliente excluído." |
| Quem usa | Só o administrador vê o menu e usa as telas. | |
| Não existe mais | Registro excluído ou endereço errado mostra a mesma tela, com o caminho de volta. | "Cliente não encontrado" |

São umas 7 regras, com um cenário do caminho certo e um do erro. Não detalhe o que já vem igual em todos.

## O que perguntar

Uma por vez, com a sua recomendação:

1. **Campos.** Quais, além de nome e situação? Para cada um: obrigatório, formato, tamanho, e se dois registros podem ter o mesmo valor.
2. **O que identifica.** Pode haver dois com o mesmo nome? Com pessoa, costuma poder, e o que não repete é o documento ou o e-mail. Com categoria, não.
3. **Quem pode.** Só o administrador, ou mais alguém vê ou muda?
4. **Em uso.** Excluir o que já foi usado em outra tela: recusa (recomendado, com "desative em vez de excluir") ou deixa?
5. **Inativo.** O que muda para ele: some das escolhas novas e continua no que já foi feito (recomendado)?
6. **Lista.** Algum campo novo aparece na lista, na busca ou no filtro?
7. **Dado pessoal** (documento, telefone, endereço): para que serve e por quanto tempo fica?

Campo com regra própria (CPF, dinheiro, data, escolha de outro cadastro) é uma regra à parte: use [casos-por-tipo.md](casos-por-tipo.md).
