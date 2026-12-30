# Cobrança

**Prefixo:** COB
**Quem valida:** Ana

O valor da consulta e o pagamento no balcão.

## Termos

| Termo | O que é |
|---|---|
| Sinal | Parte do valor paga antes da consulta |

## Regras

### RN-COB-01 · Pagamento é no balcão

**Regra:** Todo pagamento do tutor, de qualquer tipo, deve ser feito na recepção, em dinheiro ou cartão, e nada é cobrado pelo portal.
**Quem:** Recepção
**Mensagens:** "Pagamento registrado."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Conversa com Ana, 2026-11-10

**Cenários**

Dado que o Rex foi atendido
Quando a recepção registra R$ 150,00 no cartão
Então aparece "Pagamento registrado."

### RN-COB-02 · Preço da consulta

**Regra:** O preço da consulta é o da tabela em vigor no dia em que ela foi marcada.
**Quem:** Sistema
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Conversa com Ana, 2026-11-10
**Mesmo assunto:** RN-AGE-01

**Cenários**

Dado que a tabela era R$ 150,00 em 01/11/2026 e passou a R$ 180,00 em 03/11/2026
Quando a consulta marcada em 01/11/2026 acontece em 05/11/2026
Então o preço é R$ 150,00

## Em aberto

| ID | Regras | O que é | Recomendação | Situação |
|---|---|---|---|---|

## Fora

- Pagamento pela internet.
