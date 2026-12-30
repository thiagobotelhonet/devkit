## Como se trabalha aqui

O essencial da `docs/constitution.md`, que tem o resto:

- O que o sistema faz está em `docs/regras`. Código e regra que discordam: a regra vence. Dúvida de negócio para o trabalho e vai para a pessoa.
- Toda regra tem teste com o código dela no nome (`RN-PED-01`, ou `RN_PED_01` no C#). Teste não se apaga, não se pula e não se afrouxa.
- Toda rota exige login e permissão. O dado de um cliente nunca aparece para outro. Dado pessoal não vai para log.
- Só ferramenta gratuita. O que pode gerar cobrança se pergunta antes.

O caminho: `/devkit-regras` → `/devkit-plano` (com `/devkit-design` se tem tela) → `/devkit-tarefas` → `/devkit-implementar` → `/devkit-conferencia` → `/devkit-entrega`. Texto, layout ou erro que não muda regra: `/devkit-implementar` direto.

`node .devkit/scripts/entrega.mjs estado` diz onde a entrega está e o próximo passo. Os scripts de `.devkit/` se usam, não se leem: sem argumento, cada um mostra o uso.

Comando quem roda é você: a pessoa só conversa e aprova. Ela aprova digitando `aprovado`: as regras, o plano com o esboço, as tarefas e a PR. Uma trava barrou: siga o que ela diz e não procure outro caminho. Fale com a pessoa em português simples, uma decisão por vez, com a sua recomendação.
