# WakeUp Muscle no Cloudflare: idioma, login e servidor próprio

Este documento explica como publicar o frontend e manter o login sob controle do servidor Node.js, sem Supabase.

## 1. O que roda em cada lugar

- **Cloudflare Pages** publica o frontend React/Vite: telas, biblioteca, ícones, animações e arquivos estáticos.
- **Node.js em um servidor/container** executa a API de contas. O backend já existe em `api/` e não precisa de Supabase para autenticação.
- **Modo local/visitante** armazena dados no navegador/dispositivo. Não cria uma conta central nem sincroniza automaticamente entre aparelhos.

O Pages, sozinho, não executa `api/server.js` nem mantém a pasta persistente `/data`. Para cadastro, login e sincronização entre aparelhos, o backend precisa rodar em um host com Node e armazenamento persistente.

## 2. Como funciona o login do WakeUp Muscle

O próprio servidor guarda usuários, chaves de acesso, sessões e dados sincronizados na pasta definida por `DATA_DIR` (por padrão, `/data`). O segredo que protege as sessões também fica nessa pasta. Essa pasta precisa ser persistente e incluída no backup.

O projeto já oferece:

- **Passkey (WebAuthn):** a pessoa confirma o login no dispositivo/navegador com a chave de acesso cadastrada.
- **Senha opcional:** habilitada pelo administrador com `PASSWORD_LOGIN=1`. Quando desligada, as rotas e os botões de senha não são oferecidos.
- **Sessão própria:** o Node valida os acessos e emite cookie protegido para o navegador.
- **Sincronização:** depois do login, o app usa a API Node para enviar e receber os dados do perfil.

Não há dependência de Supabase nesse fluxo. Não coloque segredos nem credenciais privadas dentro do frontend.

## 3. Arquitetura recomendada com o domínio no Cloudflare

1. Continue hospedando os arquivos web no Cloudflare Pages.
2. Rode o backend Node em uma VPS ou plataforma de containers com disco persistente (Docker Compose é a opção já preparada no repositório).
3. Configure o Cloudflare para encaminhar `https://SEU-DOMINIO/api/*` ao servidor Node, mantendo o caminho `/api`.
4. Faça o site e a API serem acessados pela mesma origem HTTPS. Isso simplifica cookies de sessão e evita CORS no navegador.
5. Não coloque Cloudflare Access, SSO ou outro login externo na frente de `/api/*`: a API já controla o acesso e uma tela de login HTML/redirect bloquearia as chamadas.

Um Cloudflare Worker pode servir como proxy para o Node, mas não substitui o backend persistente. O servidor ainda precisa manter `/data`.

## 4. Variáveis necessárias no servidor Node

Exemplo de configuração (substitua o hostname pelo domínio real):

```dotenv
PORT=3000
DATA_DIR=/data
RP_ID=SEU-DOMINIO
ORIGIN=https://SEU-DOMINIO
RP_NAME=WakeUp Muscle
DEFAULT_LANG=pt-BR
ALLOW_GUEST=0
INVITE_ONLY=1
PASSWORD_LOGIN=1
```

- `RP_ID`: hostname exato usado pelas pessoas, sem protocolo e sem caminho.
- `ORIGIN`: origem HTTPS exata, com protocolo e hostname, sem caminho.
- Escolha o domínio antes de registrar passkeys. Alterar `RP_ID` depois invalida as passkeys vinculadas ao hostname anterior.
- `DEFAULT_LANG=pt-BR` faz o Node informar pt-BR aos perfis que nunca escolheram idioma. O frontend também usa pt-BR como padrão quando não existe uma preferência explícita nem configuração diferente do servidor.
- `ALLOW_GUEST=0` remove o acesso sem conta; `INVITE_ONLY=1` exige convite em novos cadastros. Crie a primeira conta administradora antes de ativar convites.
- `PASSWORD_LOGIN=1` habilita a opção de senha. Passkeys continuam disponíveis e todo acesso público deve usar HTTPS.
- Mantenha um volume persistente, por exemplo `./data:/data`. Nunca apague essa pasta ao atualizar o container.

## 5. Testes depois de publicar o backend

- `https://SEU-DOMINIO/api/health` deve responder com JSON de saúde.
- `https://SEU-DOMINIO/api/config` deve informar `default_lang: "pt-BR"` e os recursos configurados.
- Cadastro e login devem funcionar no mesmo hostname HTTPS do site.
- Reiniciar o container não pode apagar usuários nem o segredo de sessão: `/data` precisa continuar montado.
- Faça o primeiro cadastro de passkey somente no domínio definitivo.

## 6. O que ainda depende de hospedagem

O código da API e a configuração Docker estão no repositório, mas esta alteração no GitHub não cria um servidor Node, não configura volumes na sua VPS e não altera as regras do seu projeto Cloudflare. Ainda precisam ser feitos: contratar/usar um host para o Node, montar o volume persistente `/data`, definir as variáveis de ambiente e configurar o proxy `/api/*` no Cloudflare. Publicar apenas o frontend no Pages não coloca o login em produção.
