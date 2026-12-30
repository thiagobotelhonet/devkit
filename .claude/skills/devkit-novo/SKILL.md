---
name: devkit-novo
description: Cria um projeto novo com o devkit e põe no ar, ou instala e atualiza o devkit num projeto que já existe. Use quando a pessoa pedir "cria um projeto chamado X", "quero começar um sistema novo", "põe o devkit no projeto Y" ou "atualiza o devkit". Não use para construir telas nem para mudar o próprio devkit.
argument-hint: "<nome do produto> [pasta]"
---

# Projeto novo

A pessoa diz o nome; os comandos são todos seus. Fale em português simples e avise antes do que demora.

## Criar

1. **Nome e pasta.** O nome é o que aparece nas telas ("Gestão de Pedidos"). A pasta, se ela não disser, fica ao lado do devkit, com o nome em minúsculas e hífen (`../gestao-de-pedidos`). Palavra feminina leva `--artigo a`. Só pergunte se faltar o nome.
   - A pasta já existe e tem coisa dentro: pare e pergunte. Nunca apague nem escreva por cima.
2. **Crie:** `node bin/devkit.mjs novo <pasta> --produto "<Nome>" [--artigo a]`. Leva segundos. Porta ocupada por outro projeto: `--portas 24000`.
3. **Ponha no ar,** na pasta nova e em segundo plano: `node scripts/ambiente.mjs subir`. Avise que a primeira vez leva alguns minutos. Docker fechado: peça para abrir e tente de novo.
4. **Abra o painel** no navegador da pessoa (`xdg-open`, `open` ou `start`). O e-mail é `developer@example.test`. A senha está no `.env`, em `DEV_ADMIN_PASSWORD`: copie para a área de transferência, ou diga onde está. Não a escreva na conversa.
5. **Diga o próximo passo,** em duas linhas: abrir o Claude Code na pasta nova e pedir a primeira tela com as próprias palavras ("quero um cadastro de clientes com telefone e CPF"). O devkit só trabalha de dentro do projeto.

Repositório no GitHub só se a pessoa pedir.

## Instalar ou atualizar num projeto que existe

`node bin/devkit.mjs instalar <pasta> --produto "<Nome>"`. O projeto precisa ser um repositório do git. O que é do kit é regravado; o que é do projeto fica. Mostre o que mudou (`git status` na pasta) e deixe o commit para a pessoa autorizar.

Atualizar não troca as telas nem a API de um projeto já criado: isso é código do projeto.
