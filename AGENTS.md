# Regras de trabalho do WakeUp Muscle

## 1. Git e branches
- **Branch única:** trabalhe exclusivamente na branch `main`.
- Não crie branches novas, temporárias ou de preview.
- Faça commits diretamente na `main`, com mensagens claras e escopo real.
- Não mantenha funcionalidades, identidade visual, documentação ou traduções escondidas em branches paralelas.

## 2. Catálogo e mídias
- Os recursos locais em `catalogue/media/still/` e `catalogue/media/clip/` são usados no ambiente pessoal de desenvolvimento e testes, conforme os avisos existentes.
- Sempre que modificar qualquer arquivo dentro de `catalogue/`, execute:
  - `node scripts/catalogue/validate.mjs`
  - `node scripts/catalogue/build.mjs`
- Corrija os erros da validação antes de considerar o lote concluído.

## 3. Padrões de tradução pt-BR
- O idioma de destino é português do Brasil (`pt-BR`), nos arquivos `catalogue/i18n/pt-BR.json` e nos arquivos de idioma da interface.
- Preserve integralmente o identificador (`id`) de cada exercício.
- O campo `name` deve estar em **minúsculas**, com terminologia natural usada em academias brasileiras.
- O campo `description` deve conter de 1 a 2 frases claras e concisas, descrevendo o movimento e os músculos trabalhados.
- O campo `instructions` deve conter de 4 a 7 etapas curtas, diretas e no imperativo/segunda pessoa, sem travessões longos (`—`).
- Não inclua aconselhamento médico.

## 4. Interface e identidade
- Mantenha a identidade visual WakeUp Muscle. Preserve acessibilidade, legibilidade, responsividade e consistência entre PWA e Capacitor.
- Preserve acessibilidade, legibilidade, responsividade e consistência entre telas.
- Não declare testes, builds ou homologações que não tenham sido executados.


## 5. Arquitetura PWA + Android
- PWA e Capacitor usam a mesma autenticação Firebase e o adaptador Firestore `users/{uid}/state/part_*`.
- O modo visitante permanece offline-first com Zustand, `gym_state_v1` em `localStorage` e espelho nativo. Não renomeie chaves/arquivos de estado sem migração retrocompatível.
- O build Android exige os seis secrets `VITE_FIREBASE_*` documentados em `docs/UNIFIED_ARCHITECTURE.md`.
- Leia `docs/UNIFIED_ARCHITECTURE.md` antes de alterar autenticação, sincronização ou onboarding.

## 6. Regras permanentes de autenticação, identidade e compatibilidade
- **Firebase imutável sem autorização explícita:** nunca altere `VITE_FIREBASE_AUTH_DOMAIN` (deve permanecer `aura-gym-bc8c5.firebaseapp.com`), nunca crie Cloudflare Functions/proxies para autenticação e nunca troque o projeto Firebase `aura-gym-bc8c5` sem pedido explícito do proprietário.
- **Identificadores e dados imutáveis:** nunca altere o Application ID Android `ch.duartesantos.opengym.test`, a chave de persistência `gym_state_v1` ou o formato/caminho Firestore `users/{uid}/state/part_*`. Qualquer mudança só pode ocorrer mediante pedido explícito e plano de migração retrocompatível aprovado.
- **Marca visível:** não reintroduza `Aura Gym`, `AuraGen`, `OpenGym` ou `openGym` em textos apresentados ao usuário, interface, notificações, PDFs, exportações, telas Zepp/Wear OS, nomes de produto ou metadados visíveis. Identificadores técnicos legados existentes permanecem intactos quando necessários à compatibilidade; não os renomeie como parte de rebranding.
- **Homologação honesta:** nunca declare autenticação, correção, release ou integração como homologada apenas porque o código compilou ou os testes automatizados passaram. A homologação exige teste real do fluxo no navegador Web e em aparelho Android físico; informe separadamente o que foi validado automaticamente e o que ainda depende de teste manual.
- **Autenticação compartilhada:** na Web, Google usa `signInWithPopup` como fluxo principal e `signInWithRedirect` somente como fallback explícito para `auth/popup-blocked`. No Android nativo, Google usa exclusivamente `@capacitor-firebase/authentication` com `skipNativeAuth: true` e troca do ID token via Firebase JS Auth. E-mail/senha usa sempre Firebase JS Auth. A restauração inicial de `onAuthStateChanged` e de eventual resultado de redirect deve terminar antes de mostrar a tela de login.
