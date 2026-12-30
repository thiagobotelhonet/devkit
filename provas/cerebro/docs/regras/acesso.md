# Acesso

**Prefixo:** ACE
**Quem valida:** Ana

Quem entra no sistema da clínica e o que cada perfil faz.

## Termos

| Termo | O que é |
|---|---|
| Tutor | Dono do animal; usa o portal |
| Recepção | Atende o telefone e o balcão |
| Veterinário | Atende as consultas |

## Regras

### RN-ACE-01 · Só entra quem tem login

**Regra:** Toda tela exige login, e quem não tem sessão vai para a tela de entrada.
**Quem:** Todos os perfis
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Conversa com Ana, 2026-11-10

**Cenários**

Dado que Bruno não entrou no sistema
Quando ele abre o endereço da agenda
Então vê a tela de entrada

### RN-ACE-02 · Tutor só vê os próprios animais

**Regra:** O tutor só vê e só muda consultas dos animais dele, e a consulta de outro tutor responde como inexistente.
**Quem:** Tutor
**Mensagens:** "Consulta não encontrada."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Conversa com Ana, 2026-11-10
**Depende de:** RN-ACE-01

**Cenários**

Dado que a consulta 501 é do animal de Carla
Quando Bruno abre a consulta 501
Então aparece "Consulta não encontrada."

## Em aberto

| ID | Regras | O que é | Recomendação | Situação |
|---|---|---|---|---|

## Fora

- Entrar com conta de rede social.
