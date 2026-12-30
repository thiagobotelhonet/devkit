# Cancelamento

**Prefixo:** CAN
**Quem valida:** Ana

O tutor desiste da consulta pelo portal.

## Termos

| Termo | O que é |
|---|---|
| Consulta | Horário marcado de um animal com um veterinário |
| Multa | Valor cobrado de quem cancela em cima da hora |

## Regras

### RN-CAN-01 · Tutor cancela pelo portal

**Regra:** O tutor pode cancelar pelo portal qualquer consulta dele que ainda não aconteceu, Marcada ou Confirmada.
**Quem:** Tutor
**Mensagens:** "Consulta cancelada."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Pedido do balcão, 2026-11-20
**Depende de:** RN-ACE-02

**Cenários**

Dado que a consulta 501 do Rex está Confirmada para 05/11/2026 às 10:00
Quando Bruno cancela em 03/11/2026
Então ela fica Cancelada e aparece "Consulta cancelada."

### RN-CAN-02 · Multa de quem cancela em cima da hora

**Regra:** Quem cancela com menos de 24 horas de antecedência paga multa de 50% do preço da consulta, cobrada na hora no cartão salvo do tutor.
**Quem:** Tutor
**Mensagens:** "Consulta cancelada. Multa de {valor} cobrada."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Pedido do balcão, 2026-11-20
**Depende de:** RN-CAN-01

**Cenários**

Dado que a consulta 501 é em 05/11/2026 às 10:00 e custa R$ 150,00
Quando Bruno cancela em 05/11/2026 às 08:00
Então aparece "Consulta cancelada. Multa de R$ 75,00 cobrada."

### RN-CAN-03 · Consulta cancelada some depois de 30 dias

**Regra:** A consulta Cancelada é apagada do sistema 30 dias depois do cancelamento.
**Quem:** Sistema
**Prioridade:** P3
**Status:** Rascunho
**Origem:** Pedido do balcão, 2026-11-20

**Cenários**

Dado que a consulta 501 foi cancelada em 05/11/2026
Quando chega 05/12/2026
Então ela não existe mais no sistema

### RN-CAN-04 · Recepção cancela a qualquer hora

**Regra:** A recepção pode cancelar qualquer consulta que ainda não aconteceu, inclusive a Confirmada, porque é ela que atende o tutor por telefone.
**Quem:** Recepção
**Mensagens:** "Consulta cancelada."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Pedido do balcão, 2026-11-20
**Exceção de:** RN-AGE-03

**Cenários**

Dado que a consulta 501 está Confirmada
Quando Elisa, da recepção, cancela
Então ela fica Cancelada e aparece "Consulta cancelada."

### RN-CAN-05 · Avisar o veterinário pelo WhatsApp

**Regra:** Quando uma consulta é cancelada, o veterinário recebe na hora uma mensagem no WhatsApp com o animal e o horário.
**Quem:** Sistema
**Prioridade:** P2
**Status:** Rascunho
**Origem:** Pedido do balcão, 2026-11-20
**Depende de:** RN-CAN-01, RN-CAN-04

**Cenários**

Dado que a consulta 501 do Rex é com o Dr. Davi
Quando ela é cancelada
Então o Dr. Davi recebe a mensagem no WhatsApp

## Em aberto

| ID | Regras | O que é | Recomendação | Situação |
|---|---|---|---|---|

## Fora

- Remarcar pelo portal.
