# Usuários

**Prefixo:** UP
**Quem valida:** o dono do produto

Quem tem acesso ao Devkit Produto, como uma conta ganha e perde esse acesso e quem pode mexer nisso. O login é da Autenticação.

## Termos

| Termo | O que é |
|---|---|
| Vínculo | Registro que liga uma conta do Keycloak ao Devkit Produto, com nome, e-mail e situação |
| Ativo | Vínculo que vale; para entrar, a pessoa também precisa do perfil de administrador |
| Inativo | Vínculo desativado: a pessoa não entra |
| Administrador | Pessoa com vínculo Ativo e o perfil de administrador na conta do Keycloak |
| ID no Keycloak | Código da conta, copiado da aba Details da pessoa no Keycloak |

## Regras

### RN-UP-01 · Quem pode o quê

**Regra:** Só o administrador pode abrir a tela Usuários e fazer as ações dela. As outras contas veem a página de conta sem acesso, e o pedido por fora da tela é recusado sem mostrar dado de ninguém.
**Quem:** Administrador
**Mensagens:** "Sem acesso ao Devkit Produto"
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Depende de:** RN-AUT-01
**Mesmo assunto:** RN-AUT-24

**Cenários**

Dado que Paulo tem vínculo Ativo e o perfil Usuário
Quando Paulo abre o endereço da tela Usuários
Então ele vê "Sem acesso ao Devkit Produto" e o botão "Sair"

**Bordas**

- Pessoa com os dois perfis: entra e pode tudo.

### RN-UP-02 · Primeiro administrador pela infraestrutura

**Regra:** O primeiro administrador de cada ambiente deve ser criado pela infraestrutura, fora da tela, e só numa instalação sem nenhuma conta vinculada. O perfil de administrador é dado à parte, no Keycloak. As pessoas seguintes entram pelo botão "Vincular usuário".
**Quem:** Quem opera o ambiente
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Mesmo assunto:** RN-UP-42

**Cenários**

Dado que o ambiente novo não tem nenhuma conta vinculada
Quando a infraestrutura cria o primeiro administrador com a conta de Rita
Então Rita aparece como "Ativo" na lista

**Bordas**

- Já existe uma conta vinculada, mesmo Inativa, ou os dados passam dos limites: nada é gravado.

### RN-UP-03 · Vários administradores

**Regra:** Pode haver vários administradores, sem limite de quantidade.
**Quem:** Administrador
**Prioridade:** P2
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Mesmo assunto:** RN-UP-04

**Cenários**

Dado que Rita é a única administradora
Quando Rita vincula outra pessoa que já tem o perfil de administrador
Então as duas entram no Devkit Produto

### RN-UP-04 · Um perfil só nesta fase

**Regra:** Todo administrador pode fazer todas as ações da tela.
**Quem:** Administrador
**Prioridade:** P2
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Depende de:** RN-UP-01

**Cenários**

Dado que Rita vinculou uma nova administradora
Quando a nova administradora abre a tela Usuários
Então ela vê "Vincular usuário" e as ações de todas as linhas, inclusive "Desativar" na de Rita

### RN-UP-05 · Ninguém desativa a si mesmo

**Regra:** O administrador não pode desativar a própria conta, para sempre restar um administrador. Na linha dele, "Desativar" fica desligado e mostra o motivo.
**Quem:** Administrador
**Mensagens:** "Peça a outro administrador para desativar a sua conta"; por fora da tela: "Use outro administrador para desativar esta conta."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Exceção de:** RN-UP-45

**Cenários**

Dado que Rita está na tela Usuários
Quando Rita clica em "Desativar" na própria linha
Então aparece "Peça a outro administrador para desativar a sua conta" e nenhuma confirmação abre

**Bordas**

- O perfil retirado direto no Keycloak não passa por esta regra e pode deixar o ambiente sem administrador.

### RN-UP-32 · Registro na auditoria

**Regra:** Cada ação desta tela, e a criação do primeiro administrador, deve ficar na auditoria com quem fez e quando. O registro aponta a conta afetada sem guardar o nome nem o e-mail dela.
**Quem:** Sistema
**Mensagens:** "Usuário vinculado"; "Usuário desativado"; "Usuário reativado"; "Sessões do usuário encerradas"; "Primeiro administrador vinculado"
**Prioridade:** P2
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Mesmo assunto:** RN-UP-02, RN-UP-42, RN-UP-45, RN-UP-46, RN-UP-47

**Cenários**

Dado que Rita desativou Paulo em 10/12/2026 às 10:00
Quando a auditoria dessa conta é consultada
Então há o registro "Usuário desativado", com Rita como autora, às 10:00

**Bordas**

- Ação recusada, ou reativar quem já está Ativo: nenhum desses registros sai.
- Criação do primeiro administrador: o registro não tem uma pessoa como autora.

### RN-UP-39 · O que a lista mostra

**Regra:** A lista deve mostrar todos os vínculos, Ativos e Inativos, com nome, e-mail e situação, inclusive os de quem não tem o perfil de administrador. A coluna "ID no Keycloak" começa escondida e aparece pelo botão "Colunas". O perfil da pessoa não aparece.
**Quem:** Administrador
**Mensagens:** lista vazia: "Nenhum usuário vinculado."; falha ao abrir: "Tente de novo em instantes. Se continuar, fale com o suporte."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Depende de:** RN-UP-01
**Mesmo assunto:** RN-AUT-32

**Cenários**

Dado que Rita está Ativa e Paulo, com o perfil Usuário, está Inativo
Quando Rita abre a tela Usuários
Então ela vê a própria linha como "Ativo" e a de Paulo como "Inativo"

**Bordas**

- Ações do Ativo: "Encerrar sessões" e "Desativar". Do Inativo: "Reativar".
- Falha ao abrir: a mensagem vem com o botão "Tentar novamente".

### RN-UP-40 · Ordem da lista

**Regra:** A lista deve seguir a ordem em que as contas foram vinculadas, da mais antiga para a mais nova. A pessoa não pode mudar essa ordem.
**Quem:** Administrador
**Prioridade:** P3
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Mesmo assunto:** RN-UP-39, RN-UP-41

**Cenários**

Dado que Rita foi vinculada em 01/12/2026 e Paulo em 05/12/2026
Quando Rita abre a tela Usuários
Então a linha de Rita vem antes da linha de Paulo

### RN-UP-41 · Páginas da lista

**Regra:** A lista deve vir em páginas de 20 linhas, e em tela larga a pessoa pode escolher 10, 20, 30, 40 ou 50. A página e a quantidade ficam no endereço, e um link salvo abre no mesmo lugar. Página além da última abre a última, e valor que não serve volta ao padrão (página 1, 20 linhas).
**Quem:** Administrador
**Mensagens:** "Total de usuários: 25"; "Página 1 de 2"; "Linhas por página"
**Prioridade:** P2
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Depende de:** RN-UP-39

**Cenários**

Dado que há 25 vínculos
Quando Rita abre um link salvo da página 99
Então ela vê "Página 2 de 2", sem mensagem de erro

**Bordas**

- Próxima página com 25 vínculos: os 5 últimos e "Página 2 de 2".
- Página 0 ou "abc" no endereço: página 1.
- Quantidade no endereço de 10 a 100: aceita; 9 ou 101: 20 linhas.

### RN-UP-42 · Vincular uma conta do Keycloak

**Regra:** O administrador pode vincular uma conta que já existe no Keycloak, informando o ID, o nome e o e-mail, e o vínculo nasce Ativo. Vincular não cria a conta nem dá o perfil de administrador, que é dado no Keycloak. O Devkit Produto não confere se o ID existe.
**Quem:** Administrador
**Mensagens:** janela: "Dê acesso ao Devkit Produto a uma conta que já existe no Keycloak."; ajuda do ID: "No Keycloak, abra Users, escolha a pessoa e copie o ID da aba Details."; sucesso: "Usuário vinculado."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Depende de:** RN-UP-01
**Mesmo assunto:** RN-UP-43, RN-UP-44, RN-AUT-01

**Cenários**

Dado que Paulo tem conta no Keycloak e não tem vínculo
Quando Rita informa o ID, o nome e o e-mail de Paulo e clica em "Vincular"
Então aparece "Usuário vinculado." e Paulo entra na lista como "Ativo"

**Bordas**

- Paulo tem só o perfil Usuário: o vínculo é criado, e ele continua sem entrar.
- ID errado: o vínculo é criado sem servir a ninguém; não há como corrigir nem excluir, só desativar.

### RN-UP-43 · Campos do vínculo

**Regra:** ID no Keycloak, nome e e-mail são obrigatórios e podem ter até 255, 200 e 254 caracteres, contados sem os espaços das pontas, que são tirados. O e-mail deve ter um @ só, com texto antes e depois. Nenhum dos três pode ter caractere que não se grava, como a tabulação; acento e emoji são aceitos.
**Quem:** Administrador
**Mensagens:** "Informe o ID do usuário no Keycloak."; "Informe o nome."; "Informe o e-mail."; "Informe um e-mail válido."; "Use no máximo 255 caracteres."; "Use no máximo 200 caracteres."; "Use no máximo 254 caracteres."; "Há caracteres que não podem ser gravados, como a tabulação."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Mesmo assunto:** RN-UP-42

**Cenários**

Dado que Rita abriu "Vincular usuário"
Quando Rita informa o e-mail "paulo.exemplo.com.br" e clica em "Vincular"
Então aparece "Informe um e-mail válido." no campo e nada é gravado

**Bordas**

- Nome só com espaços: "Informe o nome."
- Nome com 200 caracteres: grava; com 201: "Use no máximo 200 caracteres." Um emoji conta 1.
- E-mail com 254 e ID com 255 caracteres: gravam; com um a mais: a mensagem do limite.
- "paulo@localhost": aceita. "paulo@@exemplo.com.br": recusa.
- Vários campos errados: todas as mensagens de uma vez, e o cursor vai ao primeiro.

### RN-UP-44 · Conta já vinculada

**Regra:** Uma conta do Keycloak só pode ter um vínculo, mesmo que ele esteja Inativo; nesse caso, o caminho é reativar. O que não pode repetir é o ID: o mesmo e-mail pode estar em dois vínculos.
**Quem:** Administrador
**Mensagens:** "Identidade já vinculada."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Mesmo assunto:** RN-UP-42, RN-UP-46

**Cenários**

Dado que Paulo já tem vínculo
Quando Rita vincula de novo o ID de Paulo
Então aparece "Identidade já vinculada." no campo do ID e nada é gravado

**Bordas**

- Dois administradores vinculam o mesmo ID ao mesmo tempo: um grava, o outro vê a mensagem.
- ID que só muda em maiúscula e minúscula: conta como outro ID e grava.

### RN-UP-45 · Desativar o acesso

**Regra:** O administrador pode desativar o vínculo de outra pessoa, depois de confirmar. A pessoa perde o acesso na hora, mesmo com o Devkit Produto aberto, e continua na lista como Inativo. A conta dela no Keycloak não muda.
**Quem:** Administrador
**Mensagens:** "Desativar [nome]?"; "A pessoa perde o acesso ao Devkit Produto na hora, mesmo com uma sessão aberta. Dá para reativar depois."; sucesso: "Usuário desativado."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Depende de:** RN-UP-01
**Mesmo assunto:** RN-AUT-24

**Cenários**

Dado que Paulo está Ativo
Quando Rita clica em "Desativar" na linha de Paulo e confirma
Então aparece "Usuário desativado." e a linha de Paulo passa a "Inativo"

Dado que Rita está com a tela Usuários aberta e outro administrador a desativou às 10:00
Quando Rita vai para a página 2 da lista às 10:01
Então ela vê "Sem acesso ao Devkit Produto"

**Bordas**

- A pessoa já estava Inativa: aparece "Usuário desativado." e ela continua Inativa.
- Conta que não existe, pedida por fora da tela: "Usuário não encontrado."

### RN-UP-46 · Reativar o acesso

**Regra:** O administrador pode reativar um vínculo Inativo, depois de confirmar, e ele volta a Ativo com o mesmo nome e e-mail. Os acessos dados antes da desativação não voltam a valer: o Devkit Produto pede um novo ao Keycloak, sem senha enquanto a sessão da pessoa lá existir.
**Quem:** Administrador
**Mensagens:** "Reativar [nome]?"; "A pessoa volta a entrar no Devkit Produto com a conta do Keycloak."; sucesso: "Usuário reativado."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Depende de:** RN-UP-45

**Cenários**

Dado que Paulo está Inativo
Quando Rita clica em "Reativar" na linha de Paulo e confirma
Então aparece "Usuário reativado." e a linha de Paulo passa a "Ativo"

### RN-UP-47 · Encerrar sessões

**Regra:** O administrador pode encerrar as sessões de uma pessoa Ativa, inclusive as próprias, depois de confirmar, e a situação dela não muda. Os acessos já dados deixam de valer, mas a sessão no Keycloak continua, e quem está com o Devkit Produto aberto segue usando sem digitar a senha. Para cortar o acesso, o caminho é desativar.
**Quem:** Administrador
**Mensagens:** "Encerrar as sessões de [nome]?"; "Os acessos que o Devkit Produto já recebeu para esta conta deixam de valer na API. A sessão no Keycloak continua: para encerrá-la, abra Users, a pessoa, aba Sessions, no console do Keycloak."; sucesso: "Sessões encerradas no Devkit Produto."; pessoa já Inativa: "Esta conta não está mais ativa: outro administrador a desativou. Não há sessão para encerrar."
**Prioridade:** P2
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Depende de:** RN-UP-01
**Mesmo assunto:** RN-UP-45

**Cenários**

Dado que Paulo está Ativo
Quando Rita clica em "Encerrar sessões" na linha de Paulo e confirma
Então aparece "Sessões encerradas no Devkit Produto." e Paulo continua "Ativo"

**Bordas**

- Outro administrador já desativou Paulo, mesmo com a confirmação aberta: aparece o aviso de pessoa já Inativa, e Paulo continua Inativo.
- Na própria linha, o texto começa por "Os acessos que o Devkit Produto já recebeu para a sua conta, inclusive o desta aba, deixam de valer na API."

### RN-UP-48 · Perder o acesso durante a gravação

**Regra:** Quem é desativado enquanto a própria gravação está em andamento não pode concluí-la: nada é gravado, e a janela explica o motivo. Assim, dois administradores que se desativam ao mesmo tempo não ficam os dois Inativos.
**Quem:** Administrador
**Mensagens:** "Nada foi gravado: a API não reconhece mais a sua conta como administrador ativo. Peça a outro administrador para conferir o seu acesso."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Depende de:** RN-UP-01
**Mesmo assunto:** RN-UP-05, RN-AUT-24

**Cenários**

Dado que Rita e outro administrador são os dois únicos Ativos
Quando cada um confirma a desativação do outro ao mesmo tempo
Então só a primeira vale, e o desativado vê que nada foi gravado

### RN-UP-49 · Janela durante a gravação

**Regra:** Enquanto a gravação está em andamento, a janela não pode ser fechada e os botões ficam desligados, então o clique repetido grava uma vez só. Fora desse momento, fechar a janela de vincular descarta o que foi digitado, sem perguntar.
**Quem:** Administrador
**Prioridade:** P2
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Mesmo assunto:** RN-UP-42, RN-UP-45

**Cenários**

Dado que Rita preencheu os dados de Paulo em "Vincular usuário"
Quando Rita aperta Enter duas vezes seguidas
Então um vínculo só é gravado e aparece "Usuário vinculado."

**Bordas**

- Rita cancela e abre a janela de novo: os campos estão vazios.

### RN-UP-50 · Falha ao gravar

**Regra:** Quando a gravação falha, a janela deve continuar aberta com a mensagem, e a pessoa pode tentar de novo; a tela nunca repete sozinha. Quando não dá para saber se gravou, a mensagem pede para conferir antes. Nos dois casos a lista é recarregada.
**Quem:** Administrador
**Mensagens:** falha: "Não foi possível concluir a ação. Tente de novo em instantes."; sem saber se gravou: "Não foi possível confirmar se a gravação aconteceu. Confira os dados antes de tentar de novo."; sem conexão: "Não foi possível conectar ao servidor. Verifique sua conexão."
**Prioridade:** P2
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Mesmo assunto:** RN-AUT-32, RN-UP-48

**Cenários**

Dado que o servidor está com falha
Quando Rita confirma a desativação de Paulo
Então a confirmação continua aberta com "Não foi possível concluir a ação. Tente de novo em instantes."

**Bordas**

- A falha tem código de ocorrência: a mensagem termina com "Código para o suporte: [código]."

### RN-UP-51 · Dados da própria conta

**Regra:** Cada pessoa que entra deve ver no menu o nome, o e-mail e o perfil da própria conta, e só os dela. O nome e o e-mail são os do vínculo, e não os do Keycloak.
**Quem:** Administrador
**Prioridade:** P3
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Mesmo assunto:** RN-UP-42

**Cenários**

Dado que Rita foi vinculada com o nome "Rita Souza"
Quando Rita entra no Devkit Produto
Então o menu mostra "Rita Souza", o e-mail do vínculo e "Administrador"

**Bordas**

- O nome de Rita muda no Keycloak: o menu e a lista continuam com o nome do vínculo.

## Em aberto

| ID | Regras | O que é | Recomendação | Situação |
|---|---|---|---|---|
| CF-UP-01 | RN-UP-42, RN-UP-46 | As janelas dizem que a pessoa ganha acesso ou volta a entrar, mas quem não tem o perfil de administrador continua sem entrar, e a tela não avisa | Dizer nas duas janelas que a conta também precisa do perfil no Keycloak | Aberto |
| LC-UP-02 | RN-UP-50 | Sem resposta em 15 segundos, a tela diz que não conectou, embora a gravação possa ter acontecido | Usar a mensagem que pede para conferir antes de tentar de novo | Aberto |

## Fora

Código que falta na sequência não é reaproveitado: regra nova usa o número seguinte ao maior. Ainda não construído:

- convite por e-mail, com prazo, reenvio, cancelamento e página de aceite.
- pausar com previsão de retorno, retomar e lembrete.
- excluir um vínculo.
- corrigir o nome, o e-mail ou o ID de um vínculo.
- ver e trocar o perfil pela tela; hoje é só no Keycloak.
- busca, filtro e ordem alfabética.
- esconder da lista quem não tem o perfil de administrador.
- encerrar também a sessão no Keycloak.
- avisos por e-mail.
- tela de auditoria.
- exigir chamado para mudança feita direto no Keycloak.
