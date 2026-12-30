# Formato do documento de regras

Um arquivo por tela ou assunto em `docs/regras/`, com nome em português e hífen (`pedidos.md`). O prefixo é único no projeto.

```markdown
# Pedidos

**Prefixo:** PED
**Quem valida:** Ana (comercial)

O que este assunto cobre, em uma ou duas frases.

## Termos

| Termo | O que é |
|---|---|
| Pedido faturado | Pedido com nota fiscal emitida |

## Regras

### RN-PED-01 · Cancelar o pedido em até 24 horas

**Regra:** O cliente pode cancelar o próprio pedido até 24 horas depois da criação, inclusive no minuto exato.
**Quem:** Cliente dono do pedido
**Mensagens:** "Pedido cancelado."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Conversa com Ana, 2026-11-20
**Depende de:** RN-ACE-01
**Mesmo assunto:** RN-FAT-02

**Cenários**

Dado que o pedido 1001 de Bruno foi criado em 05/11/2026 às 10:00
Quando Bruno cancela em 06/11/2026 às 09:00
Então o pedido fica Cancelado e aparece "Pedido cancelado."

**Bordas**

- Cancela às 10:00 do dia seguinte: aceita.
- Pedido de outro cliente: responde como pedido inexistente (RN-ACE-03).

## Em aberto

| ID | Regras | O que é | Recomendação | Situação |
|---|---|---|---|---|
| CF-PED-01 | RN-PED-01, RN-FAT-02 | A 01 deixa cancelar pedido faturado; a FAT-02 proíbe | Faturado não cancela | Aberto |

## Fora

- Troca de produto: fica para depois.
```

## Campos da regra

| Campo | Obrigatório | Conteúdo |
|---|---|---|
| Regra | sim | Uma a quatro frases, numa linha só, com "pode", "deve" ou "não pode" |
| Quem | sim | O perfil que faz a ação; "Sistema" só quando ninguém age |
| Mensagens | quando houver | O texto exato, entre aspas |
| Prioridade | sim | P1 (sem isso não serve), P2 (importante), P3 (pode esperar) |
| Status | sim | Rascunho, Validada (só o hook escreve) ou Descontinuada |
| Origem | sim | De onde veio, quem decidiu e quando |
| Depende de | não | Só funciona se a outra valer |
| Exceção de | não | Abre exceção na outra, com o porquê no texto |
| Substitui | não | Toma o lugar da outra, que fica Descontinuada |
| Mesmo assunto | não | Trata do mesmo dado ou da mesma ação |

Título: `### RN-<PREFIXO>-<nn> · <título>`. Cada campo fica numa linha. Cenário em Dado, Quando, Então, com dados de verdade.

## Em aberto

`CF` é conflito, `LC` é lacuna, `IM` é impedimento. A situação começa por uma destas palavras:

- `Aberto`: segura a validação das regras citadas.
- `Adiado: <quem>, <data>, <o combinado>`: a pessoa decidiu seguir sem resolver. O impedimento adiado deixa validar e ainda segura o plano.
- `Resolvido: <quem>, <data>, <a decisão>`: o texto da regra já diz a decisão.

O nome de quem decide não é seu: só registre Adiado ou Resolvido com a resposta da pessoa.
