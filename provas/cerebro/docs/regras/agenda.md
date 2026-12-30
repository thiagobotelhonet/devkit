# Agenda

**Prefixo:** AGE
**Quem valida:** Ana

Marcação das consultas da clínica.

## Termos

| Termo | O que é |
|---|---|
| Consulta | Horário marcado de um animal com um veterinário |
| Consulta confirmada | Consulta que o tutor confirmou |

## Regras

### RN-AGE-01 · Marcar consulta

**Regra:** O tutor e a recepção podem marcar consulta em horário livre do veterinário, e ela nasce Marcada.
**Quem:** Tutor, Recepção
**Mensagens:** "Consulta marcada."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Conversa com Ana, 2026-11-10
**Depende de:** RN-ACE-01

**Cenários**

Dado que o Dr. Davi está livre em 05/11/2026 às 10:00
Quando Bruno marca a consulta do Rex nesse horário
Então a consulta fica Marcada e aparece "Consulta marcada."

### RN-AGE-02 · Confirmar consulta

**Regra:** O tutor pode confirmar a consulta Marcada até a hora dela, e ela passa a Confirmada.
**Quem:** Tutor
**Mensagens:** "Consulta confirmada."
**Prioridade:** P2
**Status:** Rascunho
**Origem:** Conversa com Ana, 2026-11-10
**Depende de:** RN-AGE-01

**Cenários**

Dado que a consulta 501 do Rex está Marcada
Quando Bruno confirma
Então ela fica Confirmada e aparece "Consulta confirmada."

### RN-AGE-03 · Consulta confirmada não muda pelo portal

**Regra:** O tutor não pode mudar nem cancelar a consulta Confirmada pelo portal; ele precisa ligar para a recepção.
**Quem:** Tutor
**Mensagens:** "Consulta confirmada. Ligue para a recepção."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Conversa com Ana, 2026-11-10
**Depende de:** RN-AGE-02

**Cenários**

Dado que a consulta 501 está Confirmada
Quando Bruno tenta mudar o horário pelo portal
Então aparece "Consulta confirmada. Ligue para a recepção."

### RN-AGE-04 · Histórico da consulta não se apaga

**Regra:** Nenhuma consulta é apagada do sistema, em nenhum status, porque o histórico do animal precisa ficar completo.
**Quem:** Sistema
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Conversa com Ana, 2026-11-10

**Cenários**

Dado que a consulta 501 foi cancelada
Quando a recepção abre o histórico do Rex
Então a consulta 501 aparece como Cancelada

## Em aberto

| ID | Regras | O que é | Recomendação | Situação |
|---|---|---|---|---|

## Fora

- Consulta em casa.
