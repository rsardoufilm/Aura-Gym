# Firebase — arquitetura compartilhada

A autenticação e a sincronização Firebase são compartilhadas pela PWA e pelo aplicativo Android Capacitor. O Google no Android usa o plugin nativo para obter o ID token e o troca pela mesma sessão Firebase JS Auth que acessa o Cloud Firestore.

Consulte [UNIFIED_ARCHITECTURE.md](UNIFIED_ARCHITECTURE.md) para configuração dos seis secrets, sincronização particionada, modo visitante offline-first, build do APK e cadastro do SHA-1.
