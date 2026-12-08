# PrintCost Pro v4.0

Software B2B profissional (Micro-SaaS) de orçamentação industrial, cálculo de aproveitamento 2D/rolo e gestão de produção para gráficas, comunicação visual e impressão digital de grande formato.

## Funcionalidades Principais (v4.0.0)

- **Motor Industrial & Separação Fixo vs. Unitário**: Calcule aproveitamento de rolos e chapas rígidas (`0°` vs `90°`), custos de tinta, ilhoses/bainhas, máquinas/equipamentos (`€/hora`), overhead da empresa, mão de obra, envios, embalagens e extras.
- **Orçamentos Multi-Artigo & Simulador de Escalas**: Adicione vários artigos por orçamento e calcule escalas automáticas (`1`, `10`, `25`, `50`, `100 un.`) com diluição de custos fixos.
- **Portal Público de Aprovação Online (`/q/:token`)**: Gere um link seguro para o cliente consultar o orçamento online (sem custos nem notas internas), imprimir PDF ou **Aprovar / Solicitar Revisão**, sincronizando automaticamente o estado no histórico.
- **Importador CSV de Fornecedores & Exportação ERP**: Importe tabelas CSV (Spandex, Antalis, Hexis, etc.) com modelo descarregável para qualquer categoria e exporte ficheiros CSV linha-a-linha (NIF, líquido, IVA, total) prontos para faturação/ERP.
- **3 Documentos PDF + Partilha Direta**:
  - **Orçamento Cliente (PDF A4)** White-Label (ou com assinatura gratuita no plano Free);
  - **Folha de Obra / Ordem de Produção (PDF)** 100% técnica sem exposição de preços/margens;
  - **Relatório Técnico Interno (PDF)** com decomposição de custos e lucros;
  - Partilha direta por **WhatsApp**, **Email** e exportação **CSV**.
- **Mini-CRM & Dashboard de Rentabilidade**: Gestão de clientes (`Cliente Final`, `Revendedor`, `Agência`, `VIP`), métricas de faturação aprovada, lucro realizado, taxa de conversão e gráficos mensais.
- **2 Planos Claros (Licença Local + Cloud Pro Appwrite + Billing Lemon Squeezy)**:
  - **Licença Local (`€99` pagamento único, sem Appwrite Cloud)**: funciona 100% no navegador com backup JSON e chave de licença Lemon Squeezy, desbloqueando orçamentos multi-artigo ilimitados, clientes, máquinas/overhead, escalas, Analytics e PDFs profissionais.
  - **Cloud Pro (Trimestral / Semestral / Anual com Appwrite Cloud + Trial de 14 dias)**: adiciona autenticação (`Auth`), recuperação de palavra-passe (`/reset-password`), sincronização multi-dispositivo (`Databases`), alojamento de logótipos (`Storage`), equipa até 5 utilizadores (`Teams`) e Portal Público de Aprovação (`/q/:token`), com preços PPP (`EUR`, `USD`, `BRL`, `GBP`) e webhooks Lemon Squeezy.
  - **Modo Demo Local Automático**: Funciona integralmente offline/local no navegador caso as variáveis `VITE_APPWRITE_*` não estejam configuradas, com migração em 1 clique para a cloud após criar conta.
- **PWA Instalável, SEO, Open Graph & Code-Splitting**: Manifesto web (`manifest.webmanifest`), Service Worker offline (`sw.js`), Open Graph (`og-card.svg`), `robots.txt`, `sitemap.xml` e carregamento modular por rota/modal.

## Arquitetura

- `src/types/` — Tipos TypeScript estritos (`strict: true`).
- `src/engine/` — Motor de cálculo puro (`numbers.ts`, `nesting.ts`, `calculator.ts`, `tiers.ts`, `plans.ts`).
- `src/services/appwrite/` — Cliente Appwrite Web SDK, autenticação (`authService.ts`), sync multi-tenant (`workspaceService.ts`) e portal público (`publicQuoteService.ts`).
- `src/utils/` — Importador CSV (`catalogImport.ts`), exportação CSV/ERP (`csv.ts`), portal cliente (`publicQuote.ts`), PDFs A4 (`printReport.ts`), partilha (`share.ts`) e migração (`migration.ts`).
- `src/router.ts` — Router SPA History API leve (`/`, `/pricing`, `/login`, `/register`, `/reset-password`, `/app`, `/q/:token`, `/privacy`, `/terms`).
- `src/i18n/` — Traduções completas (`pt`, `en`, `fr`, `es`), unidades e moedas.
- `functions/billing-webhook/` — Cloud Function Appwrite para verificação HMAC-SHA256 e processamento de eventos Lemon Squeezy.
- `functions/public-quote-approval/` — Cloud Function Appwrite para servir orçamentos públicos e gravar aprovações de clientes.
- `scripts/setup-appwrite.mjs` — Script idempotente de provisionamento da base de dados, coleções (`workspaces`, `catalog_items`, `clients`, `quotes`, `public_quotes`), índices e bucket no Appwrite.
- `docs/APPWRITE_SETUP.md` — Guia completo de deployment e configuração Appwrite + Lemon Squeezy.

## Configuração & Scripts

1. Copie `.env.example` para `.env` e preencha as credenciais Appwrite & Lemon Squeezy (opcional — sem `.env` a app inicia em **Modo Demo Local**).
2. Provisione o schema no Appwrite seguindo [`docs/APPWRITE_SETUP.md`](docs/APPWRITE_SETUP.md).

```bash
npm install
npm run appwrite:setup  # Provisiona base de dados, coleções e bucket no Appwrite
npm run dev             # Servidor de desenvolvimento (porta 3000)
npm run typecheck       # Verificação estrita de tipos TypeScript
npm test                # Execução dos testes unitários (Vitest)
npm run build           # Typecheck + build de produção modular (PWA)
npm run preview         # Pré-visualização da build de produção
```
