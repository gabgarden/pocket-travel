# ✈️ TravelSpend Free (PWA) — Análise, Arquitetura e Plano de Ação

> **Objetivo:** Criar um aplicativo pessoal de controle de gastos de viagem **100% gratuito, sem paywalls, sem anúncios e com funcionamento offline real no iPhone**, seguindo os padrões da skill `software-architect` (DDD, Clean Architecture, SOLID e Pirâmide de Testes Determinística).

---

## 📊 Status Geral do Projeto

- **Fase Atual:** `Concluído — Pronto para uso e instalação no iPhone` ✅
- **Moeda:** **Real Brasileiro (BRL)** exclusivamente (simplificação solicitada pelo usuário)
- **Stack Definida:** React + TypeScript + Vite + Tailwind CSS + `vite-plugin-pwa` + IndexedDB (`idb`) + Vitest
- **Testes:** `14/14` passando (`tests/domain` e `tests/application`)
- **Build PWA:** `dist/sw.js` e `dist/manifest.webmanifest` gerados com precache completo (`308.17 KiB`)

---

## 1. Análise dos Principais Apps de Gastos de Viagem

| App | Foco Principal | Pontos Fortes | Onde Bate no Paywall (Pago) |
| :--- | :--- | :--- | :--- |
| **TravelSpend** | Orçamento solo / casal | Interface rápida, múltiplas moedas offline, cálculo de orçamento diário | Exportação CSV, sincronização em grupo, analytics avançados, acerto de contas entre várias pessoas |
| **Splitwise** | Dívidas contínuas em grupo | Ecossistema popular, divisão flexível | Conversão automática multi-moeda, leitura de recibos, gráficos, simplificação de dívidas e limite diário de lançamentos |
| **Tricount** | Divisão de contas em grupo | Gratuito para dividir contas em grupo, link compartilhável | Focado apenas em divisão de dívidas; não tem controle de orçamento pessoal/diário nem analytics ricos de viagem |
| **TrabeePocket** | Diário de gastos de viagem | Categorias visuais, conversão de moedas, notas | Exportação, múltiplas viagens/orçamentos avançados e backup em nuvem |

### 🎯 O que o NOSSO app vai unir (sem nenhum paywall):
1. **Orçamento Pessoal/Casal (estilo TravelSpend):** orçamento total, orçamento diário restante calculado dinamicamente e acompanhamento por categoria.
2. **Divisão em Grupo (estilo Tricount/Splitwise):** opcional por viagem — quem pagou, como dividir (igual ou valores exatos) e cálculo automático de "quem deve a quem" com o menor número de transferências.
3. **Multi-moeda Offline Real:** lançamento em qualquer moeda (EUR, USD, JPY, etc.) com conversão automática para a moeda base da viagem (BRL, por exemplo) usando taxas cacheadas + taxa manual editável (ideal para câmbio real de cartão/espécie).
4. **Exportação Livre:** exportação de despesas para **CSV** e backup/restauração completa em **JSON**.

---

## 2. Melhor Opção para Uso Offline no iPhone (iOS)

### Opções Avaliadas
1. **App Nativo iOS (Swift / Xcode):** Exige Mac com Xcode, conta Apple Developer (US$ 99/ano) para publicar ou reinstalação a cada 7 dias via cabo em conta gratuita. *Esforço alto.*
2. **React Native / Expo:** Mesmo problema para gerar `.ipa` e instalar permanentemente no iPhone sem Mac/Developer Account. *Esforço médio-alto.*
3. **PWA (Progressive Web App) — ESCOLHIDA ✅:**
   - **Zero custo e zero burocracia:** Sem App Store, sem Mac, sem Xcode, sem assinatura de US$ 99/ano.
   - **Experiência nativa no iPhone:** Ao abrir no Safari e tocar em **Compartilhar → Adicionar à Tela de Início**, o app ganha ícone próprio, abre em tela cheia (sem barra do Safari) e respeita a *safe area* do iPhone (notch/Dynamic Island).
   - **Offline 100% real:**
     - **Service Worker (`vite-plugin-pwa` / Workbox):** Faz cache de todo o HTML, JS, CSS, fontes e ícones para abrir mesmo em modo avião.
     - **IndexedDB:** Armazena viagens, despesas, participantes e cotações localmente no iPhone. (Dica iOS: uma vez instalado na Tela de Início, o iOS protege o armazenamento local contra limpeza automática).
   - **Segurança extra:** Função nativa de **Exportar Backup (JSON)** para salvar no iCloud Drive / Arquivos do iPhone quando quiser.

---

## 3. Arquitetura do Software (`software-architect`)

Aplicaremos **Clean Architecture + DDD** no frontend/PWA, mantendo o núcleo de negócio 100% puro e testável, isolado de React e de IndexedDB.

```text
src/
├── domain/                     # LEI 1 & 2: Puro (zero imports de React, DOM ou IndexedDB)
│   ├── shared/
│   │   ├── Clock.ts            # LEI 6: Determinismo temporal (interface Clock)
│   │   ├── DomainError.ts      # Erros de domínio tipados
│   │   └── Money.ts            # Value Object (valor em centavos + moeda)
│   ├── trip/
│   │   ├── Trip.ts             # Aggregate Root (create / reconstitute, invariantes, version)
│   │   ├── Expense.ts          # Entidade de gasto + regras de divisão
│   │   ├── Participant.ts      # Participante da viagem
│   │   ├── ExchangeRate.ts     # Value Object de taxa de câmbio
│   │   ├── TripRepository.ts   # LEI 3: Port (interface pura)
│   │   └── services/
│   │       ├── BudgetSnapshotService.ts    # LEI 7: Cálculo dinâmico de orçamento/gastos
│   │       └── DebtSettlementService.ts    # Algoritmo de simplificação de dívidas
├── application/                # LEI 4 & 5: Casos de uso (Command Pattern + OCC)
│   ├── trip/
│   │   ├── CreateTripUseCase.ts
│   │   ├── AddExpenseUseCase.ts
│   │   ├── UpdateExpenseUseCase.ts
│   │   ├── DeleteExpenseUseCase.ts
│   │   ├── GetTripSnapshotUseCase.ts
│   │   ├── ExportTripCsvUseCase.ts
│   │   └── BackupRestoreUseCase.ts
├── infra/                      # LEI 3: Adapters concretos
│   ├── persistence/
│   │   ├── indexedDbClient.ts
│   │   ├── IndexedDbTripRepository.ts      # Composition over Inheritance + mapper
│   │   └── TripPersistenceMapper.ts
│   ├── currency/
│   │   └── OfflineExchangeRateService.ts   # Taxas padrão offline + cache local
│   └── time/
│       └── SystemClock.ts
├── presentation/               # LEI 8: Thin Pages, Fat Hooks
│   ├── components/
│   │   ├── ui/                 # Primitivas sem regra de negócio (Button, Card, Modal, Input)
│   │   └── trip/               # Componentes de domínio (ExpenseItem, BudgetRing, DebtCard)
│   ├── hooks/                  # Estado assíncrono e coordenação com Use Cases
│   │   ├── useTrips.ts
│   │   ├── useTripDashboard.ts
│   │   └── useExpenseForm.ts
│   └── pages/                  # Views declarativas finas (mobile-first iOS)
│       ├── TripsListPage.tsx
│       ├── TripDashboardPage.tsx
│       ├── AddExpensePage.tsx
│       ├── SettlementsPage.tsx
│       └── BackupSettingsPage.tsx
└── tests/                      # Pirâmide de Testes Determinística
    ├── domain/                 # ~50% dos testes: invariantes, dinheiro, dívidas, snapshot
    ├── application/            # ~40% dos testes: use cases com repository in-memory + FakeClock
    └── infra/                  # ~10% dos testes: mapper e persistência
```

### Leis da Skill Aplicadas:
- **Lei 1 (Pureza de Domínio):** `src/domain` não importa React, `window`, `localStorage` ou `idb`.
- **Lei 2 (Sem Modelos Anêmicos):** `Trip` e `Expense` encapsulam estado privado, validam invariantes no construtor e usam `Trip.create(...)` e `Trip.reconstitute(...)`.
- **Lei 3 (Inversão de Dependência):** `application` depende apenas da interface `TripRepository`; `IndexedDbTripRepository` implementa o port via composição.
- **Lei 4 (Use Cases Granulares):** Cada ação é uma classe/função de caso de uso com `execute(input): Promise<output>`.
- **Lei 5 (OCC - Dois Momentos):** `Trip` carrega `version` para evitar sobrescrita acidental em edições concorrentes.
- **Lei 6 (Determinismo Temporal):** Nenhuma chamada a `new Date()` ou `Date.now()` no domínio; tudo recebe `Clock` ou `referenceDate`.
- **Lei 7 (Snapshots Dinâmicos):** Totais gastos, média diária, saldo restante e dívidas são calculados dinamicamente na leitura, nunca armazenados como contadores mutáveis sujeitos a dessincronização.
- **Lei 8 (Thin Pages, Fat Hooks):** Páginas React não conhecem IndexedDB nem regras de cálculo.

---

## 4. Plano de Ação e Controle de Estado (Checklist)

### Fase 0: Análise e Planejamento
- [x] Analisar concorrentes (TravelSpend, Splitwise, Tricount, TrabeePocket)
- [x] Definir melhor estratégia offline para iPhone (PWA via Safari)
- [x] Estruturar arquitetura seguindo `software-architect`
- [x] Criar `PROJECT_PLAN.md` para rastreamento de estado e ações

### Fase 1: Setup do Projeto & PWA Base
- [x] Inicializar projeto Vite + React + TypeScript + Tailwind CSS
- [x] Configurar Vitest para testes unitários e de aplicação
- [x] Configurar `vite-plugin-pwa` (manifest, ícones Apple Touch Icon, Service Worker offline)
- [x] Configurar meta tags específicas do iOS (`apple-mobile-web-app-capable`, `viewport-fit=cover`, status bar)

### Fase 2: Domínio Puro & Testes Unitários (`src/domain`)
- [x] Implementar `Clock`, `DomainError` e `Money` (aritmética em centavos BRL sem erro de ponto flutuante)
- [x] Implementar `Participant`, `Expense` e `Trip` (Aggregate Root)
- [x] Implementar `BudgetSnapshotService` (orçamento total, diário, por categoria e por dia)
- [x] Implementar `DebtSettlementService` (simplificação de dívidas do grupo)
- [x] Escrever testes determinísticos de domínio (11 testes passando)

### Fase 3: Camada de Aplicação & Infraestrutura Offline (`src/application` + `src/infra`)
- [x] Implementar Use Cases (`CreateTrip`, `UpdateTrip`, `DeleteTrip`, `AddExpense`, `UpdateExpense`, `DeleteExpense`, `AddParticipant`, `GetTripDashboard`, `ListTrips`, `ExportTripCsv`, `BackupTrips`, `RestoreTrips`)
- [x] Implementar `InMemoryTripRepository` para testes rápidos dos Use Cases
- [x] Escrever testes unitários para Use Cases, OCC (`ConcurrencyError`), CSV e Backup/Restore (3 testes passando)
- [x] Implementar `IndexedDbTripRepository` + `TripPersistenceMapper` + `SystemClock`

### Fase 4: Interface Mobile-First (iOS PWA) (`src/presentation`)
- [x] Criar Design System (`src/presentation/components/ui/Primitives.tsx`) com `safe-area-inset`
- [x] Criar Hooks (`useTrips`, `useTripDashboard`)
- [x] Implementar Tela de Lista de Viagens + Criação de Viagem (Solo ou Grupo) + Backup/Restore JSON
- [x] Implementar Dashboard da Viagem (Orçamento restante, diário restante, média/dia, gráfico por categoria, lista de gastos)
- [x] Implementar Lançamento Rápido e Edição de Gasto (valor em R$, categoria, data, pagador, divisão igual)
- [x] Implementar Tela de Acerto de Contas ("Quem deve a quem") e Exportação CSV

### Fase 5: Verificação, Build & Guia de Instalação no iPhone
- [x] Rodar suíte completa de testes (`npm.cmd test`) e verificar build de produção (`npm.cmd run build`)
- [x] Documentar passo a passo de uso offline no iPhone

---

## 📱 Como usar offline no iPhone (Passo a Passo)

1. **Hospedar gratuitamente (ex: Vercel, Netlify ou Cloudflare Pages):**
   - Faça deploy da pasta `dist/` (ou conecte o repositório no Vercel/Cloudflare Pages com build `npm run build` e output `dist`).
   - *Obs.:* Para testar localmente na mesma rede Wi-Fi antes de publicar, o Safari do iOS só ativa Service Worker em **HTTPS** (por isso publicar em Vercel/Cloudflare Pages gratuito com HTTPS automático é o jeito mais fácil!).
2. **Instalar no iPhone:**
   - Abra a URL HTTPS no **Safari** do iPhone.
   - Toque no ícone **Compartilhar** (quadrado com seta para cima) → **Adicionar à Tela de Início**.
   - Abra o app pelo ícone da Tela de Início: ele abrirá em tela cheia e já estará salvo em cache para funcionar **100% offline** (inclusive em modo avião).
3. **Segurança dos dados:**
   - Todos os dados ficam salvos no **IndexedDB** do aparelho.
   - Sempre que quiser guardar uma cópia no iCloud Drive / Arquivos, use o botão **Exportar JSON** na tela inicial.

---

## 📝 Log de Decisões & Progresso
- **2026-12-02:** Projeto iniciado. Definida arquitetura DDD/Clean Architecture em TypeScript e entrega como PWA offline-first para iOS.
- **2026-12-02:** Simplificado para moeda única **BRL (R$)** conforme solicitado.
- **2026-12-02:** Implementação completa concluída, `14/14` testes passando e build PWA gerado com sucesso.
- **2026-12-02:** Adicionada configuração Docker multi-stage rootless (`Dockerfile`, `nginx.conf`, `docker-compose.yml`, `.dockerignore`) na porta `8080`.


---

## 🚀 Plano v2.0 — Multi-Perfil (iOS + Android), Orçamento Individual & Sync Offline-First

### Decisões Definidas
- **Acesso aos Perfis:** Código da viagem (ex.: `RIO-4829`) + escolha do perfil + **PIN de 4 dígitos** (sem e-mail/cadastro burocrático).
- **Hospedagem / Nuvem:** **Backend próprio em Node.js + TypeScript + SQLite** rodando em container Docker, atrás de **Nginx Reverse Proxy Gateway** (mesma origem `/api/*`, zero CORS — Lei 9 da `software-architect`).
- **Orçamento:** **Individual por participante** (`personalBudget` por perfil), contabilizando gastos individuais + a fração que cabe ao participante nos gastos divididos, mantendo a aba **Divisão** para o acerto de contas do grupo.
- **Conflitos Offline:** **Last-Write-Wins (LWW)** baseado em timestamp (`updatedAt`) + **Soft Delete (`deletedAt`)** para propagar exclusões feitas offline.

### Arquitetura v2.0

```text
[iPhone PWA / Android PWA]
   ├── IndexedDB (trips + sync_outbox)   <-- Leitura e escrita instantânea offline
   └── SyncService (online / manual)
          │  POST /api/trips/:id/sync (Push outbox + Pull consolidado)
          v
[Nginx Gateway :8080] (Mesma origem, zero CORS)
   ├── /*     ──▶ Frontend PWA Estático
   └── /api/* ──▶ [Backend Node/TS :3000]
                     ├── domain/       (Entidades puras + Merge LWW)
                     ├── application/  (Use Cases: Create/Join/AuthPIN/Sync)
                     └── infra/sqlite/ (SqliteTripRepository + volume Docker)
```

### Checklist de Implementação v2.0

#### Fase 6: Evolução do Domínio & Orçamento Individual
- [x] Adicionar `inviteCode` em `Trip`, `pinHash` e `personalBudget` em `Participant`
- [x] Adicionar `createdByParticipantId`, `updatedAt` e `deletedAt` em `Expense` (soft delete para sync)
- [x] Atualizar `BudgetSnapshotService` para calcular o orçamento individual do perfil logado (somando sua fração nos splits + gastos próprios)
- [x] Atualizar testes unitários de domínio para orçamento individual e regras de merge LWW

#### Fase 7: Backend Node/TS + SQLite (Clean Architecture)
- [x] Criar projeto `backend/` com Express + `node:sqlite` seguindo `domain / application / infra`
- [x] Implementar autenticação simples por viagem + PIN (`POST /api/trips`, `GET /api/trips/code/:inviteCode`, `POST /api/trips/:id/auth`)
- [x] Implementar endpoint de sincronização (`POST /api/trips/:id/sync`) com merge LWW
- [x] Escrever testes de integração/aplicação do backend

#### Fase 8: Offline Sync Engine no PWA (`Outbox`)
- [x] Evoluir IndexedDB para incluir `sessions` (perfil ativo + token + flag `dirty`)
- [x] Implementar `SyncManager` com disparo automático ao voltar a conexão (`online` event) e botão manual de sincronizar
- [x] Adicionar indicador de status no header (`Online • Sync ativo` / `Offline • Salvando local`)

#### Fase 9: UI de Perfis, Código de Convite e Orçamento Individual
- [x] Tela de **Entrar na Viagem** (`JoinTripModal`: código da viagem + escolher/criar perfil + PIN de 4 dígitos)
- [x] Ajuste no **Resumo** para mostrar o **Meu Orçamento Individual** + alternância (`Meu Orçamento` / `Grupo Todo`)
- [x] Indicação de quem pagou e sua parte em cada lançamento

#### Fase 10: Docker Compose Full-Stack (Gateway + API + Volume)
- [x] Atualizar `nginx.conf` para fazer proxy reverso de `/api/*` para o container `api:3000`
- [x] Criar `backend/Dockerfile` multi-stage rootless e atualizar `docker-compose.yml` com volume persistente para o SQLite
- [x] Validar testes completos, build frontend e build backend
