# PrintCost Pro v4.2.0

Software B2B profissional (Micro-SaaS) de orçamentação industrial, cálculo de aproveitamento 2D/rolo, custeio real de tintas por impressora e gestão de produção para gráficas, comunicação visual e impressão digital de grande formato.

## Acesso & Transferências

| Plataforma | Link Directo | Notas |
| --- | --- | --- |
| **Web App (PWA)** | [printcostpro-psi.vercel.app](https://printcostpro-psi.vercel.app) | Sem instalação, funciona em Chrome, Edge, Safari e Firefox |
| **Windows (`.exe` NSIS)** | [PrintCost-Pro-Windows-Setup.exe](https://github.com/Xlhoube/PrintCostPRO/releases/latest/download/PrintCost-Pro-Windows-Setup.exe) | Windows 10 / 11 (64-bit) · Tauri v2 |
| **Windows (`.msi`)** | [PrintCost-Pro-Windows.msi](https://github.com/Xlhoube/PrintCostPRO/releases/latest/download/PrintCost-Pro-Windows.msi) | Instalador empresarial / IT · Tauri v2 |
| **Android (`.apk`)** | [PrintCost-Pro-Android.apk](https://github.com/Xlhoube/PrintCostPRO/releases/latest/download/PrintCost-Pro-Android.apk) | Android 8.0+ · Active fontes desconhecidas ao instalar |
| **Todas as versões** | [GitHub Releases](https://github.com/Xlhoube/PrintCostPRO/releases/latest) | Histórico e notas de lançamento |

## Funcionalidades Principais (v4.2.0)

- **Motor Industrial, Nesting 2D/Rolo & Separação Fixo vs. Unitário**: Calcule aproveitamento real de rolos e chapas rígidas (`0°` vs `90°`), ilhoses/bainhas, máquinas/equipamentos (`€/hora` opcional), tempo de setup, overhead da empresa, mão de obra (com *fallback* automático para a taxa padrão), envios, embalagens e extras.
- **Tintas Multicanal por Impressora (estilo LFP)**: Configure cada impressora com tecnologia de tinta (**Eco-Solvente**, **UV**, **Látex**, **Sublimação**, etc.), conjunto de tinteiros por canal (incluindo tintas especiais), preço por cartucho/volume em ml e consumo dinâmico (`ml/m²`) por modo de impressão/passagens.
- **Orçamentos Multi-Artigo, Simulador de Escalas & Histórico**: Adicione vários artigos por orçamento com barra de artigo fixa (*sticky*) no scroll, calcule escalas automáticas (`1`, `10`, `25`, `50`, `100 un.`) e abra qualquer orçamento do histórico numa vista de detalhe dedicada antes de enviar para o orçamentador ou imprimir.
- **Portal Público de Aprovação Online (`/q/:token`) & Alertas Push**: Link seguro para o cliente consultar o orçamento online (sem custos nem notas internas) com **botões clicáveis `Aprovado` / `Recusado` directamente no PDF**, links directos separados no **Email**, partilha automática no **WhatsApp** e notificações **Push** em tempo real.
- **Ponte Universal de Contabilidade & ERP**: Webhook universal assinado com **HMAC-SHA256** e protecção **SSRF** (compatível com Make, Zapier, n8n, Moloni, InvoiceXpress, Vendus, TocOnline e PHC), com envio manual a partir do detalhe do orçamento ou automático após aprovação.
- **Aplicações Nativas Multi-Plataforma**: Experiência sincronizada entre **Web (PWA)**, **Windows Desktop (Tauri v2)** e **Android (Capacitor)** através da conta Appwrite Cloud, com build automatizado via GitHub Actions.
- **Importador CSV de Fornecedores & Exportação ERP**: Importe tabelas CSV (Spandex, Antalis, Hexis, etc.) para qualquer categoria e exporte ficheiros CSV linha-a-linha (NIF, líquido, IVA, total) prontos para faturação/ERP.
- **3 Documentos PDF + Partilha Directa**:
  - **Orçamento Cliente (PDF A4)** White-Label com botões de aprovação (e *fallback* de impressão via `<iframe>` oculto quando pop-ups estão bloqueados);
  - **Folha de Obra / Ordem de Produção (PDF)** 100% técnica sem exposição de preços/margens;
  - **Relatório Técnico Interno (PDF)** com decomposição de custos e lucros;
  - Partilha directa por **WhatsApp**, **Email** e exportação **CSV**.
- **Mini-CRM & Dashboard de Rentabilidade**: Gestão de clientes (`Cliente Final`, `Revendedor`, `Agência`, `VIP`), métricas de faturação aprovada, lucro realizado, taxa de conversão e gráficos mensais.
- **2 Planos Claros (Licença Local + Cloud Pro Appwrite + Billing Lemon Squeezy)**:
  - **Licença Local (`€99` pagamento único, sem Appwrite Cloud)**: funciona 100% no navegador com backup JSON e chave de licença Lemon Squeezy.
  - **Cloud Pro (Trimestral / Semestral / Anual com Appwrite Cloud + Trial de 14 dias)**: autenticação (`Auth`), recuperação de palavra-passe (`/reset-password`), sincronização multi-dispositivo (`Databases`), alojamento de logótipos (`Storage`), equipa até 5 utilizadores (`Teams`), notificações Push e Portal Público de Aprovação (`/q/:token`).
  - **Modo Demo Local Automático**: funciona integralmente offline/local caso as variáveis `VITE_APPWRITE_*` não estejam configuradas, com migração em 1 clique para a cloud após criar conta.
- **PWA Instalável, Multi-idioma & Code-Splitting**: Manifesto web (`manifest.webmanifest`), Service Worker offline (`sw.js`) com recuperação automática de *chunks*, tradução completa em **PT, EN, FR e ES**, SEO/Open Graph e carregamento modular por rota/modal.

## Arquitectura

- `src/types/` — Tipos TypeScript estritos (`strict: true`).
- `src/engine/` — Motor de cálculo puro (`numbers.ts`, `nesting.ts`, `calculator.ts`, `tiers.ts`, `plans.ts`).
- `src/services/` — Serviços de domínio (`accountingBridgeService.ts`, `pushNotificationService.ts`, `supportService.ts`) e integração Appwrite em `src/services/appwrite/`.
- `src/utils/` — PDFs programáticos (`quotePdf.ts`), relatórios de impressão (`printReport.ts`), partilha (`share.ts`), portal cliente (`publicQuote.ts`), plataforma nativa (`platform.ts`), recuperação de *chunks* (`chunkRecovery.ts`), importação/exportação CSV (`catalogImport.ts`, `csv.ts`) e migração (`migration.ts`).
- `src/router.ts` — Router SPA History API leve (`/`, `/pricing`, `/login`, `/register`, `/reset-password`, `/app`, `/q/:token`, `/privacy`, `/terms`).
- `src/i18n/` — Traduções completas (`pt`, `en`, `fr`, `es`), unidades e moedas.
- `functions/billing-webhook/` — Cloud Function Appwrite para verificação HMAC-SHA256 e processamento de eventos Lemon Squeezy.
- `functions/public-quote-approval/` — Cloud Function Appwrite para servir orçamentos públicos e gravar aprovações de clientes (com Web Push).
- `functions/accounting-bridge/` — Cloud Function Appwrite proxy com guarda SSRF e assinatura HMAC-SHA256 para integração com contabilidade/ERP.
- `src-tauri/` — Projecto Tauri v2 para compilação nativa Windows (`.exe` NSIS e `.msi`).
- `capacitor.config.ts` — Configuração Capacitor para compilação nativa Android (`.apk`).
- `.github/workflows/build-native.yml` — Workflow manual (`workflow_dispatch`) para gerar o `.exe`, `.msi` e `.apk` na cloud.
- `scripts/setup-appwrite.mjs` — Script idempotente de provisionamento da base de dados, coleções, índices e bucket no Appwrite.
- `docs/APPWRITE_SETUP.md` — Guia de deployment e configuração Appwrite + Lemon Squeezy.
- `docs/NATIVE_BUILDS.md` — Guia de build nativo Windows (Tauri v2) e Android (Capacitor).

## Configuração & Scripts

1. Copie `.env.example` para `.env.local` e preencha as credenciais públicas Appwrite & Lemon Squeezy (opcional — sem `.env.local` a app inicia em **Modo Demo Local**).
2. Provisione o schema no Appwrite seguindo [`docs/APPWRITE_SETUP.md`](docs/APPWRITE_SETUP.md).

```bash
npm install
npm run appwrite:setup  # Provisiona base de dados, coleções e bucket no Appwrite
npm run dev             # Servidor de desenvolvimento (porta 3000)
npm run typecheck       # Verificação estrita de tipos TypeScript
npm test                # Execução dos testes unitários (Vitest)
npm run build           # Typecheck + build de produção modular (PWA)
npm run preview         # Pré-visualização da build de produção

# Builds nativos (ver docs/NATIVE_BUILDS.md)
npm run tauri:dev       # Desenvolvimento desktop Windows (Tauri v2)
npm run tauri:build     # Build desktop Windows (.exe / .msi)
npm run android:init    # Inicializar projecto Android (Capacitor)
npm run android:sync    # Build web + sync Android
npm run android:open    # Abrir no Android Studio
```
