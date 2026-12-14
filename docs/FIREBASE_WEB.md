# Firebase no Aura Gym Web

O Firebase é usado somente no aplicativo web do Cloudflare Pages. Android e iOS continuam usando o fluxo mobile pareado existente.

## Configuração do Firebase
1. Crie ou selecione um projeto no Firebase Console.
2. Ative Authentication: Google e E-mail/Senha.
3. Em Authorized domains, adicione auragym.aurapro.uk e os previews autorizados.
4. Crie o banco Cloud Firestore em modo de produção.
5. Publique as regras deste repositório com `firebase deploy --only firestore:rules`.
6. Registre um app Web e copie os seis valores da configuração.

As chaves VITE_FIREBASE_* são configurações públicas. A segurança vem das regras do Firestore: cada usuário autenticado só acessa users/{seu-uid} e sua subcoleção state.

## Cloudflare Pages
Cadastre estas variáveis em Settings → Environment variables para Production. Configure Preview somente se esses previews precisarem acessar o mesmo projeto:

- VITE_FIREBASE_API_KEY
- VITE_FIREBASE_AUTH_DOMAIN
- VITE_FIREBASE_PROJECT_ID
- VITE_FIREBASE_STORAGE_BUCKET
- VITE_FIREBASE_MESSAGING_SENDER_ID
- VITE_FIREBASE_APP_ID

Faça um novo deploy depois de cadastrar ou alterar as variáveis. O Vite incorpora os valores no build. Se algum estiver ausente, o site usa modo visitante local e não chama um servidor Node /api.

## Formato e segurança dos dados
- Documento de conta: users/{uid}, com e-mail, nome, revisão, identificador da escrita e quantidade de partições.
- Estado: users/{uid}/state/part_000, part_001 e assim por diante.
- Cada partição guarda um fragmento JSON de aproximadamente 150 mil caracteres.
- As gravações usam transação: leem revisão e partições, verificam a revisão-base e só então gravam.
- Se outro aparelho já gravou, a operação retorna conflito 409 e o Zustand executa a mesclagem existente.
- Limite atual: 200 partições por perfil. Exporte um backup se esse limite for atingido.

## Visitante e migração
O modo visitante continua usando Zustand/localStorage. Ao autenticar, a cópia local é marcada para adoção e passa pelo mecanismo de mesclagem existente. Um perfil novo recebe os dados locais; em um perfil com dados, o app pergunta sobre a inclusão dos registros locais. Falhas de rede não apagam a cópia local.

O logout do Firebase preserva os dados no aparelho e retorna ao modo visitante.

## Limites desta etapa
A migração cobre autenticação web e o estado principal do app. Rotas auxiliares exclusivas do servidor Node, como partes do Coach, notificações push, mídia remota e administração, não foram migradas. No web Firebase, essas chamadas são recusadas localmente em vez de enviadas a um /api inexistente. O transporte mobile permanece separado.
