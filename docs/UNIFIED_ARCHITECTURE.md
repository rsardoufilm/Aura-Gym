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
- Google usa `signInWithPopup()` como fluxo principal em todos os navegadores Web; `signInWithRedirect()` é somente fallback para `auth/popup-blocked`.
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

O workflow injeta os seis secrets antes dos builds Vite da PWA e do APK. Ele falha antes do build se algum valor estiver ausente.\n\nPara o APK Android, configure primeiro uma chave de assinatura debug persistente e cadastre estes quatro secrets: `ANDROID_DEBUG_KEYSTORE_BASE64`, `ANDROID_DEBUG_KEYSTORE_PASSWORD`, `ANDROID_DEBUG_KEY_ALIAS` e `ANDROID_DEBUG_KEY_PASSWORD`. O workflow usa essa mesma chave em todas as execuções, evitando SHA-1 variável. Cadastre também `GOOGLE_SERVICES_JSON_BASE64`: conteúdo de `frontend/android/app/google-services.json` codificado em Base64. O arquivo precisa pertencer ao projeto `aura-gym-bc8c5`, conter um cliente Android para `ch.duartesantos.opengym.test` (Application ID do sideloadDebug) e um OAuth Web client (`client_type: 3`). O workflow materializa o JSON apenas no runner, aplica o Google Services Gradle plugin e valida que `default_web_client_id` foi gerado e está dentro do APK. Não versione o JSON nem o keystore no repositório. Registre o SHA-1 da chave persistente em Firebase Console → Project settings → Android app `ch.duartesantos.opengym.test` antes de baixar o `google-services.json`.

No Firebase Console, habilite Authentication → Sign-in method → Google e Email/Password. Em Authentication → Authorized domains, inclua o domínio da PWA.

## Google Sign-In no Cloudflare Pages

O PWA usa `signInWithPopup()` como fluxo principal em navegadores desktop e móveis. `signInWithRedirect()` é permitido somente como fallback quando o Firebase retorna `auth/popup-blocked`; não crie proxy nem Cloudflare Pages Function para autenticação. Mantenha `VITE_FIREBASE_AUTH_DOMAIN=aura-gym-bc8c5.firebaseapp.com` e o projeto Firebase `aura-gym-bc8c5`. O domínio `auragym.aurapro.uk` deve permanecer autorizado em Firebase Authentication → Authorized domains. A inicialização aguarda `getRedirectResult()` (para concluir redirects antigos ou o fallback) e o primeiro evento `onAuthStateChanged` antes de mostrar a tela de login.

## Firebase Auth no PWA

O PWA em `auragym.aurapro.uk` mantém o `authDomain` padrão do projeto Firebase (`aura-gym-bc8c5.firebaseapp.com`) para preservar o fluxo OAuth já autorizado e validado anteriormente. Não trocar para o domínio personalizado nem adicionar um redirect URI OAuth customizado sem uma decisão explícita de migração e homologação. O fluxo web usa popup em todos os navegadores e redirect somente como fallback para `auth/popup-blocked`; o Capacitor Android usa o plugin nativo somente para obter o token Google e o troca pela mesma sessão Firebase JS Auth.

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
- `frontend/public/aura_gym_logo_circular_512.png` — logo antiga, mantida como fallback.
- `frontend/public/icon-180.png` — ícone de instalação/touch legado.
- `frontend/public/icon-512.png` — ícone PWA de alta resolução legado.
- `frontend/public/app-icons/default.png` e variantes `christmas.png`, `halloween.png`, `light.png`, `mono.png`, `neon.png`, `orange.png`, `pink.png`, `sky.png`, `violet.png`.

**Fonte Capacitor**
- `frontend/resources/icon.svg` — fonte principal para geração dos ícones.
- `frontend/resources/icons/christmas.svg`, `halloween.svg`, `light.svg`, `mono.svg`, `neon.svg`, `orange.svg`, `pink.svg`, `sky.svg`, `violet.svg` — variações.

**Android launcher**
- Adaptive icons: `frontend/android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml` e `frontend/android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml`.
- Em cada uma das pastas `mipmap-ldpi`, `mipmap-mdpi`, `mipmap-hdpi`, `mipmap-xhdpi`, `mipmap-xxhdpi` e `mipmap-xxxhdpi`: `ic_launcher.png`, `ic_launcher_round.png`, `ic_launcher_foreground.png` e `ic_launcher_background.png`.

O HTML, o manifesto PWA e `BrandLogo.jsx` priorizam `/branding/wakeupmuscle/logo-principal.png`. O manifesto e o splash mantêm arquivos antigos como fallback até a nova arte ser fornecida.


## Branding WakeUp Muscle — diretório oficial

Suba os arquivos oficiais em `frontend/public/branding/wakeupmuscle/`. A pasta é publicada como
`/branding/wakeupmuscle/` no PWA e no bundle Capacitor. `BrandLogo.jsx` procura, nesta ordem,
`logo-principal.png`, `logo.png`, `logo-principal.svg`, `logo.svg`, `logo-circular.png`
e `logo-quadrada.png`; se nenhum existir, mantém o fallback legado
`/aura_gym_logo_circular_512.png` e depois `/icon-512.png`. Use também estes nomes recomendados
para o material de identidade que ainda não é exibido automaticamente: `icone-quadrado.png`,
`icone-circular.png`, `banner.png`, `banner-16x9.png` e `arte-apoio-<nome>.<ext>`.

### Inventário de ativos visuais existentes (não apagar até receber os novos arquivos)

- Login e componentes que usam `BrandLogo`: `frontend/src/components/BrandLogo.jsx`; ponto atual
  de origem/fallback `frontend/public/aura_gym_logo_circular_512.png` e `frontend/public/icon-512.png`.
- HTML inicial, favicon e ícone Apple Touch: `frontend/index.html` (referencia
  `aura_gym_logo_circular_512.png`).
- Ícone PWA: `frontend/public/manifest.json` (prioridade `branding/wakeupmuscle/logo-principal.png`, com fallback para `aura_gym_logo_circular_512.png` e `icon-512.png`).
- Ícones Android padrão e variante redonda: `frontend/android/app/src/main/res/mipmap-*/ic_launcher*.png`
  e `mipmap-anydpi-v26/ic_launcher.xml` / `ic_launcher_round.xml`.
- Fontes dos ícones gerados: `frontend/resources/icon.svg` e
  `frontend/resources/icons/*.svg`; rasterização/instalação em
  `frontend/scripts/app-icons.mjs` (verifique também `scripts/app-icons.mjs` na raiz do frontend).
- Variantes Android do seletor: `mipmap-anydpi-v26/ic_launcher_<variant>.xml`, seus PNGs
  `ic_launcher_<variant>*` em cada densidade `mipmap-ldpi` a `mipmap-xxxhdpi`, bem como
  aliases `Icon<Variant>` no `AndroidManifest.xml`. A opção Christmas foi retirada do seletor;
  arquivos antigos natalinos permanecem inertes no repositório até a substituição completa.
- A logo nativa usada na tela de login é `BrandLogo.jsx`; a splash inicial também usa o logo em
  `frontend/index.html`. Ao receber os arquivos, substituir também esses pontos, o manifesto,
  os recursos Android e executar o gerador de ícones antes de publicar.

### Compatibilidade Android / Firebase Authentication

O plugin JS `@capacitor-firebase/authentication` deve estar incluído em
`frontend/android/capacitor.settings.gradle` e `frontend/android/app/capacitor.build.gradle`,
e registrado em `MainActivity.java`. `npm run build:mobile` executa `cap sync` para regenerar
as referências de plugin. A autenticação Google nativa usa `skipNativeAuth: true` e troca o ID
token na mesma instância Firebase JS Auth; e-mail/senha permanece no Firebase JS Auth.


### Identificadores antigos preservados por compatibilidade

A busca de nomes legados encontrou também estes símbolos técnicos. Não são nomes apresentados ao usuário e não devem ser renomeados durante o rebranding sem migração coordenada:

- Package/namespace Android: `ch.duartesantos.opengym`, incluindo as pastas Java em `frontend/android/app/src/main/java`, `src/gms`, `src/play`, `src/sideload`, `src/fdroid`, `src/test` e `src/testSideload`.
- Application ID da variante debug: `ch.duartesantos.opengym.test`; IDs de produção, providers e permissões derivadas do applicationId.
- Deep links e domínios: esquema `opengym://` e links HTTPS em `opengym.ch`, NFC e compartilhamento de rotinas. Esses links podem estar gravados em etiquetas NFC, favoritos e instalações antigas.
- Classes e recursos do widget: `OpenGymWidgetProvider`, `OpenGymWidgetConfigure`, `opengym_widget_info.xml` e caminhos Wear OS `/opengym/event/`.
- Nomes de testes, extensões e target iOS que ainda usam `OpenGym`; os identificadores devem ficar estáveis até existir plano explícito de migração.
- Chaves de armazenamento e sincronização de dados antigas, incluindo `gym_state_v1`, são dados do usuário e não branding.

### Arquivos natalinos desativados

A opção `christmas` foi removida de `frontend/src/lib/app-icon-variants.js`, portanto não é oferecida no seletor de ícones. Permanecem como arquivos gerados/legados (não escolher nem regenerar como ícone principal) os mipmaps `ic_launcher_christmas*`, `frontend/public/app-icons/christmas.png`, `frontend/resources/icons/christmas.svg`, `frontend/ios/App/App/Assets.xcassets/AppIcon-Christmas.appiconset` e os registros nativos antigos. A funcionalidade de tema sazonal Natal foi mantida separada do ícone do aplicativo.
