# Autenticação

**Prefixo:** AUT
**Quem valida:** o dono do produto

Quem entra no Devkit Produto, como entra, quanto tempo a sessão dura e como a pessoa sai. Vínculo, Ativo, Inativo e Administrador estão nos Termos de Usuários.

Pessoas dos exemplos: Rita, administradora ("rita.souza@exemplo.com.br"); Paulo, com vínculo Ativo e o perfil Usuário; Davi, com o vínculo desativado; João, sem conta ("joao@exemplo.com.br").

## Termos

| Termo | O que é |
|---|---|
| Keycloak | O serviço que guarda o e-mail, a senha e o código de cada conta e mostra as páginas do login |
| Conta | O cadastro da pessoa no Keycloak, ativo ou desativado |
| Páginas do login | Página de entrada, de senha, do código, "Esqueceu a senha?", de criar a senha e de cadastrar o código |
| Página de entrada | A primeira das páginas do login, que pede só o e-mail |
| Código | Os 6 dígitos do aplicativo autenticador cadastrado na conta |
| Sessão | O período em que a pessoa fica logada num navegador |
| Texto genérico | "Não foi possível concluir o login. Volte ao login e tente de novo." |

## Regras

### RN-AUT-01 · Quem entra no Devkit Produto

**Regra:** Só o administrador pode entrar: conta ativa no Keycloak, vínculo Ativo e perfil de administrador. Qualquer outra conta ativa passa pelas páginas do login e cai na página de conta sem acesso, que só oferece "Sair". A conta desativada no Keycloak é recusada logo depois da senha.
**Quem:** Todos os perfis
**Mensagens:** título "Sem acesso ao Devkit Produto"; texto "Sua conta entrou, mas não tem acesso ao Devkit Produto. Se você já tinha acesso, ele pode ter sido retirado ou a conta, desativada. Fale com quem administra o sistema."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit

| Conta | O que vê |
|---|---|
| Administrador com vínculo Ativo | a primeira tela do menu (RN-AUT-20) |
| Perfil Usuário, ou sem perfil | a página de conta sem acesso |
| Sem vínculo, ou com vínculo Inativo | a página de conta sem acesso |
| Desativada no Keycloak | o texto genérico, depois da senha certa (RN-AUT-31) |

**Cenários**

Dado que Rita é administradora, com vínculo Ativo
Quando Rita informa a senha e o código corretos
Então ela entra no Devkit Produto

Dado que Paulo tem vínculo Ativo e o perfil Usuário
Quando Paulo informa a senha e o código corretos
Então ele vê "Sem acesso ao Devkit Produto" e o botão "Sair"

**Bordas**

- Pessoa com os perfis Usuário e de administrador: entra.
- Paulo, na página de conta sem acesso, digita o endereço de uma tela: volta à mesma página.

### RN-AUT-02 · Sem estar logado, vai para a página de entrada

**Regra:** Quem abre qualquer endereço do Devkit Produto sem estar logado deve ir direto para a página de entrada, sem clicar em nada. O Devkit Produto não tem campo de senha próprio.
**Quem:** Pessoa sem sessão no navegador
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit

**Cenários**

Dado que Rita não está logada neste navegador
Quando Rita abre o endereço da tela Usuários
Então ela vê a página de entrada, sem ver a tela antes

### RN-AUT-03 · Páginas do login com o visual do Devkit Produto

**Regra:** As páginas do login devem ter a marca e as cores do Devkit Produto e todo o texto em português do Brasil, em qualquer navegador. Não há troca de idioma.
**Quem:** Pessoa sem sessão no navegador
**Prioridade:** P2
**Status:** Rascunho
**Origem:** Modelo inicial do devkit

**Cenários**

Dado que o navegador de Rita está configurado em inglês
Quando Rita chega à página de entrada
Então vê a marca do Devkit Produto e os textos em português, sem opção de idioma

**Bordas**

- Painel ao lado do formulário: traz textos de exemplo ("Tudo o que a sua equipe precisa, num só lugar."), para o produto trocar pelos dele.

### RN-AUT-04 · A página de entrada pede o e-mail primeiro

**Regra:** A página de entrada, com o título "Entrar no Devkit Produto", mostra só o campo "E-mail" e o botão "Continuar", que leva à página de senha. O caminho deve ser o mesmo para e-mail com e sem conta, para não revelar quem tem conta.
**Quem:** Pessoa sem sessão no navegador
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Depende de:** RN-AUT-02

**Cenários**

Dado que João não tem conta e está na página de entrada
Quando João informa "joao@exemplo.com.br" e clica em "Continuar"
Então ele vê a página de senha, igual à de quem tem conta

### RN-AUT-05 · Conferência do e-mail na entrada

**Regra:** O e-mail é obrigatório e deve ter exatamente um "@", com texto antes e depois. Os espaços das pontas são tirados antes de conferir, e maiúsculas e minúsculas não fazem diferença. Fora disso, "Continuar" não sai da página e mostra a mensagem.
**Quem:** Pessoa sem sessão no navegador
**Mensagens:** "Informe o seu e-mail, como nome@empresa.com.br."
**Prioridade:** P2
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Depende de:** RN-AUT-04

**Cenários**

Dado que Rita está na página de entrada
Quando Rita informa "rita.souza" e clica em "Continuar"
Então ela continua na página e vê "Informe o seu e-mail, como nome@empresa.com.br."

**Bordas**

- Vazio, só espaços, "rita.souza@", "@exemplo.com.br" ou "rita.souza@@exemplo.com.br": mesma mensagem.
- "RITA.SOUZA@EXEMPLO.COM.BR" com espaço nas pontas: segue e entra na conta de Rita.

### RN-AUT-06 · Página de senha

**Regra:** A página de senha mostra o e-mail informado, sem edição, com "Trocar de usuário", que volta à página de entrada, e "Esqueceu sua senha?". A pessoa pode ver a senha digitada com "Mostrar senha", e a página avisa quando a tecla de maiúsculas está ativada.
**Quem:** Pessoa sem sessão no navegador
**Mensagens:** "A tecla de maiúsculas está ativada."
**Prioridade:** P2
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Depende de:** RN-AUT-04

**Cenários**

Dado que Rita informou o e-mail na página de entrada
Quando Rita clica em "Continuar"
Então ela vê o e-mail sem edição, o campo "Senha", "Trocar de usuário" e "Esqueceu sua senha?"

### RN-AUT-07 · Senha errada ou e-mail sem conta

**Regra:** A senha errada e o e-mail sem conta devem receber a mesma recusa, que não diz qual dos dois está errado. A pessoa continua na página de senha.
**Quem:** Pessoa sem sessão no navegador
**Mensagens:** "E-mail ou senha inválidos."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Depende de:** RN-AUT-06

**Cenários**

Dado que Rita está na página de senha
Quando Rita informa uma senha errada e clica em "Entrar"
Então ela continua na página e vê "E-mail ou senha inválidos."

Dado que João não tem conta e está na página de senha
Quando João informa qualquer senha e clica em "Entrar"
Então ele vê "E-mail ou senha inválidos."

### RN-AUT-08 · Bloqueio por tentativas

**Regra:** Depois de 5 erros seguidos de senha ou de código, a conta fica bloqueada por 1 minuto, e cada nova série de 5 erros soma 1 minuto ao bloqueio, até 15 minutos. Durante o bloqueio, até a senha certa é recusada, com a mensagem e o botão "Voltar para o Devkit Produto". O bloqueio acaba sozinho e nunca é permanente, para ninguém travar a conta de outra pessoa de propósito. A contagem zera quando a pessoa entra ou depois de 12 horas sem erro.
**Quem:** Pessoa sem sessão no navegador
**Mensagens:** "Muitas tentativas de entrar em pouco tempo. Aguarde alguns minutos e tente de novo."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Mesmo assunto:** RN-AUT-07, RN-AUT-09, RN-AUT-31

**Cenários**

Dado que Rita errou a senha 5 vezes seguidas, a última às 10:00:00
Quando Rita informa a senha certa às 10:00:30
Então ela continua na página de senha e vê "Muitas tentativas de entrar em pouco tempo. Aguarde alguns minutos e tente de novo."

Dado que Rita errou a senha 5 vezes seguidas, a última às 10:00:00
Quando Rita informa a senha certa às 10:01:05
Então ela vai para a página do código

**Bordas**

- 10 erros seguidos: 2 minutos. 75 erros ou mais: 15 minutos.
- 3 erros de senha, a senha certa e 2 erros de código: bloqueia, porque só entrar zera a contagem.
- Dois erros com menos de 1 segundo entre eles: bloqueia por 1 minuto.
- E-mail sem conta: nunca bloqueia. Por isso, quem erra 5 vezes descobre se o e-mail tem conta.

### RN-AUT-09 · Código de 6 dígitos em todo login

**Regra:** Depois da senha certa, a pessoa deve informar o código do aplicativo autenticador, e sem ele não entra. O código é pedido em todo login, inclusive depois de "Sair", sem opção de lembrar o dispositivo. A conta sem código cadastra um antes de entrar.
**Quem:** Pessoa sem sessão no navegador
**Mensagens:** "Código inválido. Use o próximo código que o aplicativo mostrar."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Depende de:** RN-AUT-06
**Mesmo assunto:** RN-AUT-08

**Cenários**

Dado que Rita informou a senha certa
Quando Rita digita o código que o aplicativo mostra
Então ela entra no Devkit Produto

Dado que Rita informou a senha certa
Quando Rita digita "000000", que não é o código dela
Então ela continua na página do código e vê "Código inválido. Use o próximo código que o aplicativo mostrar."

**Bordas**

- O código trocou no aplicativo enquanto Rita digitava: o anterior ainda vale por 30 segundos.
- Ambiente local de quem desenvolve: não pede o código, salvo quando ele é ligado para teste.

### RN-AUT-11 · Política de senha

**Regra:** A senha deve ter de 12 a 64 caracteres, não pode ser o e-mail da pessoa nem repetir uma das 3 últimas, e deve ser digitada igual nos dois campos. Não há exigência de maiúscula, número ou símbolo, nem troca periódica: o tamanho protege mais. Vale para a primeira senha e para a senha nova.
**Quem:** Pessoa que cria ou troca a própria senha
**Mensagens:** curta: "Use pelo menos 12 caracteres."; longa: "Use no máximo 64 caracteres."; igual ao e-mail: "A senha não pode ser o seu e-mail."; repetida: "Use uma senha diferente das 3 últimas."; campos diferentes: "As senhas não coincidem."; em branco: "Por favor, informe a senha."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Mesmo assunto:** RN-AUT-14

**Cenários**

Dado que Rita está na página de criar a senha
Quando Rita informa "cafe com pao de queijo" nos dois campos e clica em "Salvar senha"
Então a senha é gravada

Dado que Rita está na página de criar a senha
Quando Rita informa "acesso2026" nos dois campos e clica em "Salvar senha"
Então a senha não é gravada e aparece "Use pelo menos 12 caracteres."

**Bordas**

- 11 caracteres: recusa. 12 e 64: grava. 65: recusa.
- Depois de usar as senhas A, B e C, nesta ordem: A, B e C são recusadas.

### RN-AUT-12 · Pedido de senha nova

**Regra:** Quem não está logado pode pedir uma senha nova em "Esqueceu sua senha?", informando o e-mail e clicando em "Enviar link". Os espaços das pontas são tirados, e com o e-mail em branco o pedido não sai. O formato do e-mail não é conferido.
**Quem:** Pessoa sem sessão no navegador
**Mensagens:** descrição da página: "Enviaremos para o seu e-mail um link para criar uma senha nova."; em branco: "Informe o e-mail."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Depende de:** RN-AUT-06
**Mesmo assunto:** RN-AUT-05

**Cenários**

Dado que Rita está na página "Esqueceu a senha?"
Quando Rita clica em "Enviar link" com o e-mail em branco ou só com espaços
Então o pedido não sai e aparece "Informe o e-mail."

### RN-AUT-13 · A resposta ao pedido não revela a conta

**Regra:** Depois do pedido de senha nova, a página deve mostrar sempre a mesma confirmação. Só a conta ativa no Keycloak recebe o link, no e-mail com que ela entra, mesmo que o vínculo tenha outro e-mail. A página não diz quando nada foi enviado.
**Quem:** Pessoa sem sessão no navegador
**Mensagens:** "Se houver uma conta com este e-mail, enviamos um link para criar uma senha nova. Ele vale por 30 minutos."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Depende de:** RN-AUT-12

**Cenários**

Dado que Rita tem conta ativa
Quando Rita pede o link para "rita.souza@exemplo.com.br"
Então ela vê a confirmação e recebe o e-mail

Dado que João não tem conta
Quando João pede o link para "joao@exemplo.com.br"
Então ele vê a mesma confirmação e nenhum e-mail é enviado

**Bordas**

- Conta desativada no Keycloak: mesma confirmação, nenhum e-mail.
- Davi (vínculo Inativo, conta ativa): recebe o link, troca a senha, entra e vê a página de conta sem acesso (RN-AUT-01).
- O envio do e-mail falha: mesma confirmação, e a pessoa não fica sabendo da falha.

### RN-AUT-14 · O link de senha nova vale 30 minutos e uma vez

**Regra:** O link de senha nova vale 30 minutos a partir do pedido e só pode ser usado uma vez. O link vencido ou já usado não troca a senha.
**Quem:** Pessoa que pediu a senha nova
**Mensagens:** "Este link expirou. Peça um novo na tela de login."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Depende de:** RN-AUT-13

**Cenários**

Dado que Rita pediu o link às 14:00
Quando Rita abre o link às 14:25
Então ela vê a página "Crie uma senha nova"

Dado que Rita pediu o link às 14:00
Quando Rita abre o link às 14:31
Então a senha não é trocada e aparece "Este link expirou. Peça um novo na tela de login."

**Bordas**

- Rita trocou a senha às 14:10 e abre o mesmo link às 14:15: mensagem de link vencido.

### RN-AUT-16 · Trocar a senha não apaga o código

**Regra:** Trocar a senha pelo link não pode remover o código da conta nem entrar sozinho: a pessoa vê a confirmação e entra de novo, com a senha nova e o código de sempre. Assim, quem só tem acesso ao e-mail da pessoa não consegue entrar.
**Quem:** Pessoa que pediu a senha nova
**Mensagens:** "Sua conta foi atualizada."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Depende de:** RN-AUT-14
**Mesmo assunto:** RN-AUT-09, RN-AUT-35

**Cenários**

Dado que Rita trocou a senha pelo link às 14:10
Quando Rita informa a senha nova na página de senha às 14:15
Então a página do código pede o código do aplicativo que ela já usava

### RN-AUT-20 · Destino depois de entrar

**Regra:** Depois de entrar, a pessoa volta à página que tinha pedido, com tudo o que estava no endereço, como a página da lista. Sem página pedida, vai para a primeira tela do menu que ela vê. Um endereço de fora do Devkit Produto nunca pode ser destino. A página pedida se perde na aba em que a pessoa clicou em "Sair" e quando a entrada leva mais de 10 minutos.
**Quem:** Administrador
**Prioridade:** P2
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Depende de:** RN-AUT-02

**Cenários**

Dado que Rita não está logada e abre a tela Usuários na página 2 da lista
Quando Rita entra com a senha e o código
Então ela volta à tela Usuários, na página 2 da lista

**Bordas**

- Rita leva 11 minutos para entrar: vai para a primeira tela do menu, e não para a página que tinha pedido.
- Link de login que manda voltar para outro site: vai para a primeira tela do menu.

### RN-AUT-21 · Duração da sessão

**Regra:** A sessão termina depois de 30 minutos sem uso ou 8 horas depois do login, o que vier primeiro. Conta como uso abrir uma tela, trocar de página, salvar ou voltar para a aba do Devkit Produto; a tela aberta e parada não conta. Até 25 minutos sem uso, a sessão sempre continua; entre 25 e 30, pode já ter terminado.
**Quem:** Pessoa logada
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit

**Cenários**

Dado que Rita entrou às 09:00 e usou o Devkit Produto pela última vez às 13:00
Quando Rita clica numa tela às 13:31
Então ela vai para a página de entrada

Dado que Rita entrou às 09:00 e usou o Devkit Produto sem parar
Quando Rita clica numa tela às 17:01
Então ela vai para a página de entrada

**Bordas**

- Último uso às 13:00 e clique às 13:25: a tela abre.
- O Devkit Produto reinicia numa atualização: todos vão para a página de entrada na próxima ação.
- 21º login da mesma conta ao mesmo tempo: encerra a sessão dela usada há mais tempo.

### RN-AUT-22 · Sessão que termina durante o uso

**Regra:** Quando a sessão termina, a próxima ação da pessoa a leva direto para a página de entrada, sem gravar nada, e depois de entrar ela vai à página que essa ação pedia. O que estava digitado e não foi salvo se perde. Não há aviso antes de a sessão terminar nem mensagem depois.
**Quem:** Pessoa logada
**Prioridade:** P2
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Depende de:** RN-AUT-21
**Mesmo assunto:** RN-AUT-20

**Cenários**

Dado que a sessão de Rita terminou enquanto ela preenchia "Vincular usuário"
Quando Rita clica em "Vincular"
Então nada é gravado e ela vai para a página de entrada

Dado que a sessão de Rita terminou com a tela Usuários na página 1
Quando Rita vai para a página 2 da lista e entra de novo
Então ela volta à tela Usuários, na página 2

### RN-AUT-23 · Fechar o navegador encerra a sessão

**Regra:** Fechar o navegador encerra a sessão, e o próximo acesso pede e-mail, senha e código. As páginas do login não têm "Lembrar de mim".
**Quem:** Pessoa logada
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Mesmo assunto:** RN-AUT-21

**Cenários**

Dado que Rita entrou às 09:00 e fechou o navegador às 09:20
Quando Rita abre o Devkit Produto às 09:25
Então ela vai para a página de entrada

**Bordas**

- Fecha só a aba e abre outra no mesmo navegador: continua logada.
- Navegador configurado para continuar de onde parou: pode reabrir logado, até a sessão terminar pelo tempo.

### RN-AUT-24 · Perder o acesso com a sessão aberta

**Regra:** Quem tem o vínculo desativado com a sessão aberta vai para a página de conta sem acesso na próxima ação. Quem perde o perfil de administrador ou tem a conta desativada no Keycloak pode continuar por no máximo 5 minutos; depois, vai para a página de conta sem acesso (perfil) ou para a página de entrada (conta).
**Quem:** Administrador que perdeu o acesso
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Depende de:** RN-AUT-01

**Cenários**

Dado que Rita está com a tela Usuários aberta e o perfil dela foi retirado no Keycloak às 10:00
Quando Rita vai para a página 2 da lista às 10:06
Então ela vê "Sem acesso ao Devkit Produto" e o botão "Sair"

Dado que a conta de Rita foi desativada no Keycloak às 10:00
Quando Rita vai para a página 2 da lista às 10:06
Então ela vai para a página de entrada e não consegue entrar

### RN-AUT-25 · Sair

**Regra:** "Sair", no menu do usuário e na página de conta sem acesso, encerra a sessão neste navegador, sem pedir confirmação, e leva para a página de entrada. O próximo login deve pedir a senha e o código, mesmo no mesmo navegador.
**Quem:** Pessoa logada
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Depende de:** RN-AUT-02

**Cenários**

Dado que Rita está logada, com a tela Usuários aberta
Quando Rita clica em "Sair" no menu do usuário
Então ela vai para a página de entrada, e entrar de novo pede a senha e o código

### RN-AUT-26 · Sair numa aba tira as outras

**Regra:** "Sair" numa aba deve levar na hora todas as outras abas do Devkit Produto no mesmo navegador para a página de entrada, sem nenhum clique. Quem entra de novo por uma dessas abas volta à página que ela mostrava.
**Quem:** Pessoa logada
**Prioridade:** P2
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Depende de:** RN-AUT-25
**Mesmo assunto:** RN-AUT-20

**Cenários**

Dado que Rita tem a tela Usuários aberta em duas abas, uma delas na página 2 da lista
Quando Rita clica em "Sair" na outra aba
Então a aba da página 2 vai na hora para a página de entrada e, se Rita entrar por ela, volta à página 2

### RN-AUT-27 · Outros dispositivos continuam logados

**Regra:** "Sair" encerra só a sessão deste navegador. A pessoa pode encerrar as outras com "Sair dos outros dispositivos", que vem marcado ao salvar uma senha nova e desmarcado ao cadastrar o código. Os outros dispositivos vão para a página de entrada em no máximo 5 minutos.
**Quem:** Pessoa logada
**Prioridade:** P2
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Depende de:** RN-AUT-25
**Mesmo assunto:** RN-AUT-21, RN-AUT-24

**Cenários**

Dado que Rita está logada no notebook e no celular
Quando Rita clica em "Sair" no notebook
Então ela continua logada no celular

Dado que Rita está logada no notebook e abriu o link de senha nova no celular
Quando Rita salva a senha nova com "Sair dos outros dispositivos" marcado
Então, 6 minutos depois, a próxima ação dela no notebook leva para a página de entrada

**Bordas**

- Rita desmarca a opção e salva a senha nova: o notebook continua logado.
- "Encerrar sessões", na tela Usuários, não encerra a sessão no Keycloak (RN-UP-47).

### RN-AUT-28 · Sair só sai com conexão

**Regra:** Quando "Sair" não chega ao Devkit Produto (sem rede, rede sem internet ou Devkit Produto fora do ar), a pessoa não sai: em até 5 segundos aparece o aviso, e a tela e as outras abas ficam como estavam. A tela não pode fingir a saída, porque a sessão continua valendo para quem usar o computador depois.
**Quem:** Pessoa logada
**Mensagens:** "Não foi possível conectar ao Devkit Produto. Verifique sua internet e tente de novo."
**Prioridade:** P2
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Exceção de:** RN-AUT-25

**Cenários**

Dado que Rita está na tela Usuários, com o navegador sem rede
Quando Rita clica em "Sair"
Então em até 5 segundos ela vê o aviso de conexão e a tela Usuários continua aberta

### RN-AUT-29 · Falha do Keycloak ao sair

**Regra:** Quando o Devkit Produto responde, mas não consegue encerrar a sessão no Keycloak, a pessoa vê a página de falha com o botão "Tentar de novo". A sessão continua valendo até uma nova tentativa dar certo, para a tela não dizer que saiu sem ter saído.
**Quem:** Pessoa logada
**Mensagens:** título "Não foi possível sair"; texto "Não foi possível concluir a ação. Tente de novo em instantes."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Exceção de:** RN-AUT-25

**Cenários**

Dado que Rita está logada e o Keycloak está fora do ar
Quando Rita clica em "Sair"
Então ela vê "Não foi possível sair" e o botão "Tentar de novo"

Dado que a saída de Rita falhou e o Keycloak voltou
Quando Rita clica em "Tentar de novo"
Então ela vai para a página de entrada

### RN-AUT-30 · Falha do Devkit Produto ao entrar

**Regra:** Quando o Devkit Produto não consegue abrir ou concluir o login, a pessoa vê a página de falha com "Tentar de novo", sem nenhum detalhe técnico. Se o Keycloak cai depois de o Devkit Produto já ter falado com ele, a pessoa pode ver a página de erro do próprio navegador.
**Quem:** Pessoa sem sessão no navegador
**Mensagens:** título "Não foi possível entrar"; texto "Não foi possível entrar agora. Tente de novo em instantes."
**Prioridade:** P2
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Mesmo assunto:** RN-AUT-02

**Cenários**

Dado que o Devkit Produto acabou de iniciar e o Keycloak não responde
Quando Rita abre o Devkit Produto sem estar logada
Então ela vê "Não foi possível entrar" e "Tentar de novo"

**Bordas**

- Devkit Produto sem a configuração do login: mesma página, sem citar a configuração.

### RN-AUT-31 · Outras mensagens da entrada

**Regra:** Nas páginas do login, cada situação da tabela mostra a mensagem dela, e qualquer outro erro sem mensagem nestas regras mostra o texto genérico, nunca um texto em inglês. A página de entrada e a de senha devem ser concluídas juntas em até 30 minutos, a do código em até 30, e as de criar a senha e de cadastrar o código em até 5. Passado o prazo, o aviso de tempo esgotado aparece quando a pessoa envia a página, com o botão "Voltar para o Devkit Produto".
**Quem:** Pessoa sem sessão no navegador
**Mensagens:** cookies: "Para entrar no Devkit Produto, ative os cookies do navegador e tente de novo."; tempo esgotado: "O tempo para entrar acabou. Volte ao login e tente de novo."; texto genérico: "Não foi possível concluir o login. Volte ao login e tente de novo."
**Prioridade:** P2
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Mesmo assunto:** RN-AUT-01, RN-AUT-08, RN-AUT-14

| Situação | Mensagem |
|---|---|
| Cookies desativados no navegador | cookies |
| O prazo da página acabou | tempo esgotado |
| Conta desativada no Keycloak | texto genérico, para não revelar que ela existe |
| A pessoa desistiu, ou o Keycloak recusou uma etapa | texto genérico |

**Cenários**

Dado que o navegador de Rita bloqueia cookies
Quando Rita tenta entrar
Então ela vê "Para entrar no Devkit Produto, ative os cookies do navegador e tente de novo."

Dado que Rita abriu a página de entrada às 10:00 e informou o e-mail às 10:20
Quando Rita envia a senha às 10:31
Então ela vê "O tempo para entrar acabou. Volte ao login e tente de novo." e "Voltar para o Devkit Produto"

**Bordas**

- Página de criar a senha aberta às 14:00 e enviada às 14:06: tempo esgotado.
- "Voltar para o Devkit Produto" com outra aba já logada no mesmo navegador: entra sem pedir a senha.

### RN-AUT-32 · Falha do servidor durante o uso

**Regra:** Se o Keycloak cai durante o uso, a pessoa continua logada, e o Devkit Produto funciona por até 5 minutos; depois, cada ação mostra a mensagem de falha até o Keycloak voltar ou a sessão terminar pelo tempo. O uso durante a queda não estende a sessão. As mesmas mensagens valem para toda falha do servidor e, quando há um código para o suporte, ele aparece no fim do texto.
**Quem:** Administrador
**Mensagens:** ao abrir uma tela ou trocar de página: "Tente de novo em instantes. Se continuar, fale com o suporte."; ao salvar ou fazer outra ação: "Não foi possível concluir a ação. Tente de novo em instantes."; no fim, quando há código: "Código para o suporte: [código]."
**Prioridade:** P2
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Mesmo assunto:** RN-AUT-21, RN-AUT-30

**Cenários**

Dado que Rita está na tela Usuários e o Keycloak caiu há 10 minutos
Quando Rita vai para a página 2 da lista
Então ela vê "Tente de novo em instantes. Se continuar, fale com o suporte." e continua logada

**Bordas**

- O Keycloak cai às 10:00 e volta às 10:10: às 10:11, a página 2 abre sem pedir a senha.
- O Keycloak cai às 10:00 e volta às 10:45: às 10:46, Rita vai para a página de entrada, mesmo tendo usado o Devkit Produto na queda.
- Falta rede no navegador: "Não foi possível conectar ao servidor. Verifique sua conexão."

### RN-AUT-33 · Sem cadastro próprio

**Regra:** Ninguém pode criar a própria conta: as páginas do login não têm "Criar conta". Quem administra cria a conta no Keycloak e depois a vincula na tela Usuários.
**Quem:** Pessoa sem sessão no navegador
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Mesmo assunto:** RN-AUT-04

**Cenários**

Dado que João não tem conta
Quando João procura "Criar conta" nas páginas do login
Então a opção não existe

**Bordas**

- João abre direto o endereço de cadastro do Keycloak: vê o texto genérico e não cria conta.

### RN-AUT-34 · Ajuda para quem está sem acesso

**Regra:** A página de entrada e a de senha devem mostrar, abaixo do formulário, a ajuda para quem está sem acesso.
**Quem:** Pessoa sem sessão no navegador
**Mensagens:** "Já usa o Devkit Produto e está sem acesso? Fale com quem administra o sistema."
**Prioridade:** P3
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Mesmo assunto:** RN-AUT-33

**Cenários**

Dado que Paulo não está logado
Quando Paulo abre o Devkit Produto
Então a página de entrada mostra a ajuda abaixo do formulário

### RN-AUT-35 · Código perdido

**Regra:** Quem perde o aplicativo autenticador pede ajuda a quem administra, que deve confirmar quem está pedindo por um canal fora do e-mail antes de apagar o código no Keycloak. O Devkit Produto não tem tela para isso. No próximo login, depois da senha certa, a pessoa cadastra um código novo antes de entrar.
**Quem:** Quem administra o Keycloak
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Depende de:** RN-AUT-09

**Cenários**

Dado que Rita perdeu o celular e o código dela foi apagado depois da confirmação por telefone
Quando Rita entra com a senha certa
Então ela cadastra um código novo antes de entrar

**Bordas**

- Rita pede por e-mail e ninguém consegue falar com ela por outro canal: o código não é apagado, porque quem invadiu o e-mail já consegue trocar a senha.

### RN-AUT-38 · Página de conta do Keycloak fechada

**Regra:** Ninguém pode usar a página de conta do próprio Keycloak para trocar a senha, mexer no código ou ver as sessões: quem abre o endereço dela vê o texto genérico. Por ela, quem pegasse a sessão de outra pessoa apagaria o código sem a confirmação de quem administra.
**Quem:** Pessoa com conta
**Mensagens:** "Não foi possível concluir o login. Volte ao login e tente de novo."
**Prioridade:** P1
**Status:** Rascunho
**Origem:** Modelo inicial do devkit
**Mesmo assunto:** RN-AUT-12, RN-AUT-31, RN-AUT-35

**Cenários**

Dado que Rita está logada no Devkit Produto
Quando Rita abre o endereço da página de conta do Keycloak
Então ela vê "Não foi possível concluir o login. Volte ao login e tente de novo."

## Em aberto

| ID | Regras | O que é | Recomendação | Situação |
|---|---|---|---|---|

## Fora

Os códigos RN-AUT que não aparecem acima são do que ainda não foi construído e não são reaproveitados.

- Ainda não construído: link de primeiro acesso com prazo de 7 dias e mensagem própria de convite vencido; hoje o link sai pelo console do Keycloak, com o prazo dele.
- Ainda não construído: limite de um e-mail de senha nova por minuto para o mesmo endereço.
- Ainda não construído: e-mail de senha nova com o texto do Devkit Produto; hoje sai o e-mail padrão do Keycloak.
- Ainda não construído: tentar de novo o e-mail que falhou e registrar a falha no Devkit Produto.
- Ainda não construído: aviso por e-mail de que a senha foi alterada.
- Ainda não construído: primeiro acesso e aviso de senha alterada sempre no e-mail de login; hoje isso vale só para a senha nova.
- Ainda não construído: todo e-mail da conta saindo pelo Devkit Produto, com registro de envios.
- Telas para quem tem o perfil Usuário.
- Entrar com o login da empresa.
- Guardar o que estava digitado quando a sessão termina.
- Histórico de entradas, falhas e bloqueios dentro do Devkit Produto.
- Desligar conta por falta de uso.
