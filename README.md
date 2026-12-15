<p align="center">
  <img src="assets/aura-gym-banner.svg" alt="WakeUp Muscle — Seu treino, seus dados, sob seu controle." width="100%" />
</p>

# WakeUp Muscle

Aplicativo de musculação e acompanhamento de treinos, mantido neste repositório para desenvolvimento, testes e uso pessoal/local.

O foco deste projeto é organizar rotinas e exercícios, registrar sessões de treino e acompanhar a evolução em um ambiente sob controle do próprio usuário. Esta documentação descreve o estado do código neste repositório; não representa uma oferta de serviço hospedado, distribuição pública ou suporte comercial.

## Objetivos do projeto

- Manter uma experiência de treino organizada, com rotinas, exercícios e histórico.
- Desenvolver e revisar o catálogo de exercícios e suas traduções, incluindo **português do Brasil (pt-BR)**.
- Trabalhar com os recursos de mídia disponíveis localmente no repositório para desenvolvimento e testes.
- Permitir evolução e homologação do aplicativo em ambiente local, antes de qualquer distribuição.

## Repositório e organização

Repositório: [rsardoufilm/Aura-Gym](https://github.com/rsardoufilm/Aura-Gym)

Diretórios e arquivos importantes:

| Caminho | Finalidade |
|---|---|
| `frontend/` | Interface web em React e Vite, além da configuração do aplicativo móvel com Capacitor. |
| `api/` | Código da API e serviços locais do aplicativo. |
| `catalogue/exercises/` | Dados-base dos exercícios, organizados por identificador. |
| `catalogue/i18n/` | Traduções do catálogo, incluindo `pt-BR.json`. |
| `catalogue/media/` | Recursos de mídia usados localmente pelo catálogo. |
| `docs/` | Documentação técnica e guias do projeto. |
| `scripts/catalogue/` | Scripts de validação, geração e preparação do catálogo. |
| `AGENTS.md` | Regras de trabalho, versionamento e manutenção do projeto. |
| `NOTICE.md` | Avisos e escopo de uso dos recursos locais de mídia. |

## Ambiente local

Clone o repositório e entre na pasta do projeto:

```bash
git clone https://github.com/rsardoufilm/Aura-Gym.git
cd Aura-Gym
```

Instale as dependências do frontend e inicie o servidor de desenvolvimento:

```bash
npm --prefix frontend install
npm --prefix frontend run dev
```

O Vite exibirá no terminal o endereço local para abrir a aplicação. Se houver falha na instalação ou inicialização, confira a versão do Node.js, a saída completa do npm e as dependências declaradas em `frontend/package.json`.

### Validar e gerar o catálogo

Sempre que arquivos do catálogo forem alterados, execute os dois comandos abaixo na raiz do repositório:

```bash
node scripts/catalogue/validate.mjs
node scripts/catalogue/build.mjs
```

A validação verifica a estrutura e as regras dos dados. A geração atualiza os artefatos derivados do catálogo. Corrija os erros apontados pela validação antes de considerar a alteração concluída.

### Gerar o frontend

```bash
npm --prefix frontend run build
```

O comando gera a versão web de produção e prepara as mídias do catálogo no diretório de saída. Se o build falhar, verifique primeiro os erros reportados pelo Vite e pelos scripts executados ao final do comando.

### Execução local com Docker (opcional)

Se o ambiente tiver Docker e Docker Compose instalados, é possível construir as imagens a partir do código deste checkout:

```bash
docker compose up -d --build
```

A configuração usa a porta web definida em `.env` (por padrão, `8080`). Consulte o arquivo `docker-compose.yml` e os guias em `docs/` antes de expor o serviço à rede. Para interromper os contêineres:

```bash
docker compose down
```

## Catálogo e idioma pt-BR

Cada exercício possui um identificador próprio. Preserve esse identificador ao corrigir ou traduzir uma entrada, pois ele é usado para relacionar exercícios, rotinas e registros.

As traduções em português brasileiro ficam em `catalogue/i18n/pt-BR.json`. Siga as regras de conteúdo e formatação descritas em `AGENTS.md`: nomes naturais de academia em português brasileiro, descrições objetivas e instruções curtas e diretas.

## Mídias e uso pessoal/local

Os arquivos de mídia presentes em `catalogue/media/still/` e `catalogue/media/clip/` fazem parte do ambiente local de desenvolvimento, testes, prototipação visual e integração entre os espaços de trabalho pessoais do mantenedor.

O escopo de uso desses arquivos neste projeto é o definido em [NOTICE.md](NOTICE.md) e em [AGENTS.md](AGENTS.md). Este README não amplia direitos de terceiros nem concede autorização para redistribuir, publicar ou comercializar os arquivos de mídia separadamente. Ao trabalhar com esses recursos, preserve os avisos existentes e mantenha o uso dentro do escopo local/pessoal documentado.

## Documentação

Consulte [docs/README.md](docs/README.md) para o índice de documentação técnica. Outros pontos de entrada úteis:

- [Arquitetura](docs/ARCHITECTURE.md)
- [Aplicativo móvel](docs/MOBILE.md)
- [Integrações](docs/INTEGRATIONS.md)
- [Importação de dados](docs/DATA_IMPORTS.md)
- [Módulos](docs/MODULES.md)

## Fluxo de trabalho

Todas as alterações devem ser feitas diretamente na branch `main`. Não crie branches novas nem mantenha trabalho de desenvolvimento em branches paralelas.

Antes de concluir mudanças no catálogo, execute a validação e a geração descritas acima. Para mudanças de interface, confira também o build do frontend. Registre no commit o escopo real da alteração e não declare testes ou builds que não tenham sido executados.

## Licença e avisos

A licença do código-fonte é a indicada no arquivo [LICENSE](LICENSE). Os avisos e o escopo de uso dos recursos locais de mídia estão documentados separadamente em [NOTICE.md](NOTICE.md).

O uso deste checkout é voltado ao desenvolvimento e uso pessoal/local. A licença do código não deve ser interpretada como licença independente para redistribuir os arquivos de mídia.
