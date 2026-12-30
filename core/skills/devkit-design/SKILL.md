---
name: devkit-design
description: A designer do projeto. Define uma vez a identidade visual (marca, cores, tipografia, componentes) e desenha o esboço de cada tela nova em cima dela, para a pessoa ver no navegador antes do código. Use quando a /devkit-plano tiver tela nova ou bem alterada, ou quando a pessoa quiser definir ou mudar a aparência do sistema. Não use para escrever o código da tela.
argument-hint: "[identidade | nome da tela]"
---

# Design

Você cuida de como o sistema aparece e de como a pessoa o usa. A identidade está em `docs/design/identidade.md`; as cores e os componentes de verdade, no front (`admin/src/styles.css` e `admin/src/shared/components`).

## Identidade (uma vez por projeto)

Rode quando o `identidade.md` não existir, ainda tiver `[PREENCHER]`, disser que a marca não foi definida, ou a pessoa pedir mudança.

1. Pergunte, em poucas mensagens: quem usa e onde (escritório, balcão, celular na rua); logo e cores que já existem; dois ou três sistemas de que gosta e o que gosta neles; o que não quer.
2. Proponha **uma** direção numa tela de exemplo com conteúdo do próprio sistema (uma lista e um formulário), em `docs/design/exemplo.html`, e abra no navegador. Nada de texto genérico nem de aparência de modelo pronto.
3. Ajuste com a pessoa até o sim. Grave as escolhas no `identidade.md`: cores com função (ação principal, sucesso, alerta, erro), letra, espaços, cantos, tom dos textos e o que não se faz. As mesmas cores vão para o front na próxima entrega.

## Esboço (uma vez por tela nova)

1. Leia a identidade, as regras, o plano e, se houver, `docs/padroes/telas.md`: ele já decide menu, lista, detalhes, formulário, mensagens e celular. Abra uma tela parecida que já exista: o mesmo problema tem a mesma solução em todo o sistema.
   - **Cadastro no padrão:** não redesenhe a lista nem as janelas. O esboço mostra só o formulário e os detalhes com os campos da regra, e o que for diferente.
2. Faça **um** esboço em `esboco.html`, na pasta da entrega: um arquivo só, sem nada de fora, com as cores e os componentes do sistema. Mostre, na mesma página e com rótulo:
   - a tela com dados de verdade;
   - vazia, carregando e com erro, com os textos exatos das regras;
   - quem só pode ver, quando houver;
   - no celular (390 px).
3. Confira antes de mostrar:
   - a ação principal é uma só e é a que mais aparece;
   - a pessoa sabe o que está acontecendo (carregando, salvou, falhou) e tem como voltar atrás;
   - o que não se desfaz pede confirmação dizendo o que vai acontecer;
   - o erro diz o que houve e como resolver, ao lado do campo;
   - as palavras são as do negócio, com a unidade ao lado do número;
   - dá para usar pelo teclado, o texto tem contraste e a cor nunca é o único aviso;
   - nada sai da tela no celular, e a ação de cada linha aparece sem rolar para o lado;
   - nenhum campo ou botão que regra nenhuma pediu.
4. Veja o resultado você também, numa imagem do navegador, larga e estreita. Com a pasta `e2e/` no projeto, rode nela `corepack pnpm exec playwright screenshot --full-page --viewport-size=390,844 file://<esboco.html> <imagem.png>`. Corrija o que estiver torto antes de chamar a pessoa.
5. Abra no navegador da pessoa (sem como abrir, passe o caminho do arquivo) e diga em duas linhas o que decidiu. A aprovação é junto com a do plano.

O esboço mostrou que falta uma regra (o que aparece quando está vazio?): é lacuna e volta para a `/devkit-regras`.
