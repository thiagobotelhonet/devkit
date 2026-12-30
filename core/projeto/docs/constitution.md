# Constitution

O que vale em todo o projeto e não se negocia em cada entrega. Curto de propósito. Muda só com o ok da pessoa responsável, num commit próprio que diz o porquê.

## Negócio

1. O que o sistema faz está em `docs/regras`. Código que faz diferente da regra é defeito, e regra que ninguém escreveu não vira código.
2. Na dúvida de negócio, o trabalho para e a pessoa decide.

## Qualidade

3. Toda regra tem teste automático com o código dela no nome, escrito antes do código e visto falhando.
4. Teste não se apaga, não se pula e não se afrouxa para passar.
5. Quem confere não é quem escreveu.
6. A revisão tem uma rodada, uma correção e uma olhada no corrigido. O que sobrar vai para a pessoa.

## Segurança e dados

7. Toda rota exige login e permissão. A que não exigir diz por quê no plano. As prevenções de `docs/padroes/seguranca.md`, quando o projeto tem esse documento, valem em toda entrega, e a exceção também se explica no plano.
8. O dado de um cliente nunca aparece para outro, nem em mensagem de erro, contagem ou exportação.
9. Dado pessoal só com motivo escrito na regra. Não vai para log, nome de arquivo nem endereço de página.
10. Senha, chave e token ficam fora do repositório.

## Técnica

11. Back em .NET, front em React na pasta `admin`, com telas em shadcn/ui, e banco PostgreSQL. Componente visual sai do shadcn/ui ou se monta com as peças dele, sem outra biblioteca de tela. Trocar uma peça é decisão da pessoa.
12. Só ferramenta gratuita. O que pode gerar cobrança se pergunta antes.
13. A mudança no banco é por migração, que roda duas vezes sem estragar e não apaga dado sem o ok da pessoa.
14. A solução mais simples que atende a regra. Peça nova só quando a que existe não serve, com o motivo no plano.
