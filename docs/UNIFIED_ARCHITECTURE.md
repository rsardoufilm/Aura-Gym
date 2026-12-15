# WakeUp Muscle — arquitetura unificada PWA + Android

## Objetivo e invariantes

A PWA e o APK Capacitor compartilham Firebase Authentication, Cloud Firestore e o mesmo estado de treino. O visitante continua offline-first.

- Firebase Authentication: Google e e-mail/senha.
- Firestore: metadados em `users/{uid}` e estado em `users/{uid}/state/part_000`, `part_001` etc.
- Zustand é a fonte do estado em execução.
- `gym_state_v1` em `localStorage` permanece como persistência local/visitante.
- O APK mantém também o espelho nativo durável. Os nomes internos antigos são compatibilidade de dados, não identidade visual.
- A primeira adoção da conta usa `setUser(..., { adopt: true })` e `adoptProfile(...)`; nunca sobrescreva cegamente a cópia local com o primeiro pull.

## Autenticação

### PWA
- E-mail/senha usa Firebase JS Auth.
- Google usa popup em desktop e redirect em navegadores móveis quando necessário.
- Persistência: `browserLocalPersistence`.

### Android / Capacitor
- Firebase JS Auth usa `indexedDBLocalPersistence` dentro da WebView.
- Google usa `@capacitor-firebase/authentication` com o fluxo nativo do Android.
- A chamada usa `skipNativeAuth: true`, obtém o Google ID token e troca o token por uma credencial da mesma instância Firebase JS Auth com `signInWithCredential`.
- O Firestore JS SDK usa essa mesma sessão JS; não existe uma segunda conta Firebase isolada na camada nativa.
- E-mail/senha usa os mesmos métodos Firebase JS Auth da PWA.
- Não usar `signInWithPopup` ou `signInWithRedirect` dentro da WebView nativa.
- Se a autenticação ou a rede falhar, preserve a cópia local. O modo visitante continua disponível.

## Sincronização Firestore

O adaptador `frontend/src/lib/firebase-sync.js` mantém o protocolo de revisão já utilizado pela store:
- `users/{uid}`: `revision`, `chunkCount`, `wid`, e-mail, nome, foto e timestamps.
- `users/{uid}/state/part_NNN`: blocos JSON do estado.
- Transações verificam a revisão-base e recusam sobrescritas concorrentes com `revision-conflict`.
- A store usa `mergeStates`, `adoptProfile` e a cópia local antes do primeiro pull.

Não altere a estrutura de estado, regras de mesclagem, IDs de exercícios ou chaves de persistência durante o rebranding.

## Secrets obrigatórios no GitHub Actions

Cadastre em **Settings → Secrets and variables → Actions → New repository secret** estes seis nomes exatos. Os valores são os dados de configuração do app Web no Firebase; não são service-account keys.

| Secret | Valor |
|---|---|
| `VITE_FIREBASE_API_KEY` | API key do app Firebase |
| `VITE_FIREBASE_AUTH_DOMAIN` | Domínio Auth, normalmente `<project-id>.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | Project ID |
| `VITE_FIREBASE_STORAGE_BUCKET` | Storage bucket |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Sender ID |
| `VITE_FIREBASE_APP_ID` | App ID |

O workflow injeta os seis secrets antes dos builds Vite da PWA e do APK. Ele falha antes do build se algum valor estiver ausente.

No Firebase Console, habilite Authentication → Sign-in method → Google e Email/Password. Em Authentication → Authorized domains, inclua o domínio da PWA.

## SHA-1 do certificado debug Android

O workflow gera o APK com o keystore debug padrão do runner GitHub Actions:
- Keystore: `~/.android/debug.keystore`.
- Alias: `androiddebugkey`.
- Senha padrão: `android`.
- O SHA-1 é impresso no log da etapa **Build WakeUp Muscle Android debug APK** e no resumo da execução.

Passo a passo:
1. Abra Firebase Console → Project settings → Your apps.
2. Registre o app Android com o application ID da variante de teste: `ch.duartesantos.opengym.test`. O sufixo `.test` é mantido para permitir instalar o APK de teste ao lado da versão de produção.
3. Em SHA certificate fingerprints, clique em Add fingerprint e cole o SHA-1 exibido no GitHub Actions.
4. Em Authentication → Sign-in method, confirme que Google está habilitado.
5. Salve as alterações. Se o Console pedir atualização de configuração Android/OAuth, siga as instruções apresentadas.

**Importante:** o keystore debug do runner hospedado é efêmero; uma nova máquina/execução pode gerar outro SHA-1. Para builds reproduzíveis ou distribuição, configure um keystore persistente e cadastre também seu fingerprint. Nunca use o keystore debug como chave de release.

## Build e artifact

Workflow: `.github/workflows/aura-gym-preview.yml`, branch única `main`.
- valida catálogo, strings e testes de regressão;
- constrói a PWA;
- executa `npm run build:mobile` (Vite + Capacitor sync);
- executa `:app:assembleSideloadDebug`;
- publica o artifact `wakeup-muscle-android-debug` por 14 dias.

O APK é de debug, não é assinatura de release/Play Store. O application ID, namespace nativo, esquema de deep links e chaves internas permanecem estáveis para não invalidar dados ou instalações antigas.

## Identidade e arquivos de logo

Nome visível do produto: **WakeUp Muscle**. O rebranding não renomeia IDs de pacote, namespaces Java, deep links, nomes de arquivos de estado nem chaves de armazenamento legadas.

Arquivos exatos para substituir quando a nova logo for fornecida:

**Web / PWA**
- `frontend/public/aura_gym_logo_circular_512.png` — logo atualmente referenciada pelo HTML e pelo manifesto.
- `frontend/public/icon-180.png` — ícone de instalação/touch.
- `frontend/public/icon-512.png` — ícone PWA de alta resolução.
- `frontend/public/app-icons/default.png` e variantes `christmas.png`, `halloween.png`, `light.png`, `mono.png`, `neon.png`, `orange.png`, `pink.png`, `sky.png`, `violet.png`.

**Fonte Capacitor**
- `frontend/resources/icon.svg` — fonte principal para geração dos ícones.
- `frontend/resources/icons/christmas.svg`, `halloween.svg`, `light.svg`, `mono.svg`, `neon.svg`, `orange.svg`, `pink.svg`, `sky.svg`, `violet.svg` — variações.

**Android launcher**
- Adaptive icons: `frontend/android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml` e `frontend/android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml`.
- Em cada uma das pastas `mipmap-ldpi`, `mipmap-mdpi`, `mipmap-hdpi`, `mipmap-xhdpi`, `mipmap-xxhdpi` e `mipmap-xxxhdpi`: `ic_launcher.png`, `ic_launcher_round.png`, `ic_launcher_foreground.png` e `ic_launcher_background.png`.

O manifesto PWA e o HTML ainda apontam para `aura_gym_logo_circular_512.png`; substitua o arquivo e revise os apontamentos quando a nova logo for recebida. Mantenha o fallback até validar PWA, Android e o build final.
