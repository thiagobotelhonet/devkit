# Identidade visual

**Marca:** ainda não definida. O sistema nasce com uma paleta neutra, em preto, branco e cinza, pronta para uso. A `/devkit-design identidade` troca pela marca do produto.
**Quem usa e onde:** equipe interna, no computador do escritório e, de vez em quando, no celular.
**Direção:** calma e direta. O conteúdo aparece mais que a moldura.

As cores de verdade ficam em `admin/src/styles.css`, num lugar só, e valem também para as páginas do login. Quem troca uma cor roda `corepack pnpm check:contrast` na pasta `admin`: ele mede o contraste do claro e do escuro.

## Cores

| Função | Nome no código | Claro | Escuro |
|---|---|---|---|
| Ação principal | `primary` | quase preto, texto branco | cinza bem claro, texto quase preto |
| Marca | `brand`, `brand-mark` | igual à ação principal | igual à ação principal |
| Fundo da página | `canvas` | cinza muito claro | quase preto |
| Cartão, janela e tabela | `card`, `popover` | branco | cinza escuro |
| Texto de apoio | `muted-foreground` | cinza médio | cinza claro |
| Sucesso | `success` | verde escuro | verde claro |
| Alerta | `warning` | laranja escuro | amarelo |
| Erro e ação que não volta | `destructive` | vermelho escuro | rosa claro |
| Informação | `info` | azul | azul claro |

## Letra, espaço e cantos

- Letra Geist, instalada com o sistema, sem depender de internet. Título da página, texto e legenda: três tamanhos bastam numa tela.
- Espaço pela escala do Tailwind, sem medida avulsa. Mais espaço entre grupos do que dentro deles.
- Cantos de 10 px, com os menores derivados desse valor.
- Claro, escuro ou o do computador da pessoa: ela escolhe no menu dela.

## Tom dos textos

- Português do Brasil, frase curta, a palavra do negócio.
- O botão diz a ação: "Vincular usuário", nunca "OK" nem "Confirmar".
- O erro diz o que houve e o que fazer: "Não foi possível conectar. Verifique sua internet e tente de novo."

## O que não se faz

- Cor escrita direto na tela, fora do `styles.css`.
- Cor como único aviso: a situação tem sempre a palavra junto.
- Duas ações principais na mesma tela.
- Enfeite que não ajuda a decidir: gradiente, sombra pesada, ícone solto, animação sem motivo.
