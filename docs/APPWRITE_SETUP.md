# Guia de Configuração Cloud (Appwrite + Lemon Squeezy)

O **PrintCost Pro v3.0** funciona em **Modo Demo Local** imediatamente (sem configuração) e ativa **Autenticação Cloud, Sincronização Multi-Dispositivo, Equipas (Teams) e Faturação SaaS** assim que configurares o Appwrite.

---

## 1. Criar Projeto no Appwrite Cloud

1. Acede a [cloud.appwrite.io](https://cloud.appwrite.io) e cria um projeto (região recomendada: **Frankfurt / EU** para conformidade RGPD).
2. Em **Overview -> Add Platform -> Web App**, adiciona os teus domínios autorizados:
   - `localhost` (desenvolvimento local)
   - O teu domínio de produção (ex: `app.printcostpro.com` ou `*.vercel.app`)
3. Em **Overview -> Settings -> API Keys -> Create API Key**, gera uma chave temporária com permissões de `databases.read`, `databases.write`, `collections.read`, `collections.write`, `attributes.write`, `indexes.write`, `buckets.read`, `buckets.write` para correr o script de setup.

---

## 2. Provisionar Base de Dados, Coleções e Storage em 1 Comando

Copia `.env.example` para `.env.local` (nunca faças commit do `.env.local`) e preenche `APPWRITE_ENDPOINT`, `APPWRITE_PROJECT_ID` e `APPWRITE_API_KEY`:

```bash
APPWRITE_ENDPOINT="https://fra.cloud.appwrite.io/v1" \
APPWRITE_PROJECT_ID="teu_project_id" \
APPWRITE_API_KEY="tua_api_key" \
npm run appwrite:setup
```

O script `scripts/setup-appwrite.mjs` cria automaticamente de forma idempotente:
- Base de dados `printcost_pro`
- Coleções com `documentSecurity: true` e índices:
  - `workspaces` (plano, estado, trial, empresa, definições)
  - `workspace_billing` (**exclusiva do servidor**, `permissions: []` — fonte autoritativa de facturação escrita apenas pelo `billing-webhook` via API Key; impede escalada de plano pelo cliente)
  - `catalog_items` (vinis, chapas, laminações, tintas, acabamentos, extras, envios, embalagens, máquinas)
  - `clients` (CRM de clientes)
  - `quotes` (orçamentos multi-artigo)
- Bucket `company_logos` (máx. 2MB, formatos `png`, `jpg`, `jpeg`, `webp`)

---

## 3. Configurar Pagamentos (Lemon Squeezy) & Webhook no Appwrite

1. Cria os 2 produtos na Lemon Squeezy:
   - **Licença Local (Pagamento Único — `€99`)**: produto "Single payment" com **License Keys ativadas** (sem depender de conta Appwrite; recomenda-se limite de 5+ ativações por chave para troca de computador/browser).
   - **Cloud Pro (Subscrição com Appwrite Cloud)**: produto recorrente com 3 variantes:
     - **Trimestral** (`€59/trimestre`)
     - **Semestral** (`€105/semestre`)
     - **Anual** (`€179/ano`)
2. Copia os links de checkout para as variáveis públicas `VITE_LEMONSQUEEZY_*` no teu `.env.local` e no painel da Vercel/Cloudflare (e opcionalmente `VITE_LEMONSQUEEZY_LOCAL_STORE_ID` / `PRODUCT_ID` / `VARIANT_ID` para validar estritamente a chave de licença).
3. Faz deploy da função em `functions/billing-webhook/` no Appwrite (**Runtime: Node.js 22**, **Execute: `any`**) e define as variáveis de ambiente da Function:
   - `APPWRITE_ENDPOINT`
   - `APPWRITE_PROJECT_ID`
   - `APPWRITE_API_KEY` (com permissão `documents.read` e `documents.write` nas coleções `workspaces` e `workspace_billing`)
   - `LEMONSQUEEZY_WEBHOOK_SECRET`
   - `LEMONSQUEEZY_VARIANT_CLOUD_QUARTERLY`, `LEMONSQUEEZY_VARIANT_CLOUD_SEMIANNUAL`, `LEMONSQUEEZY_VARIANT_CLOUD_ANNUAL`
4. Na Lemon Squeezy (**Settings -> Webhooks**), aponta o URL público da Function do Appwrite para os eventos:
   - `order_created`
   - `subscription_created`
   - `subscription_updated`
   - `subscription_cancelled`
   - `subscription_expired`
   - `subscription_payment_failed`

---

## 4. Portal Público de Aprovação Online (`v4.0`)

1. O comando `npm run appwrite:setup` já cria a coleção `public_quotes` (com índice único em `token`).
2. Faz deploy da função em `functions/public-quote-approval/` no Appwrite (**Runtime: Node.js 22**, **Execute: `any`**) com as variáveis de ambiente:
   - `APPWRITE_ENDPOINT`, `APPWRITE_PROJECT_ID`, `APPWRITE_API_KEY` (permissões `documents.read` e `documents.write` nas coleções `public_quotes` e `quotes`).
3. Copia o URL público da Function para `VITE_APPWRITE_PUBLIC_QUOTE_FUNCTION_URL`.
4. Os clientes podem aceder diretamente a `/q/<token>` para rever e aprovar ou solicitar revisão do orçamento sem autenticação, actualizando automaticamente o estado no teu Histórico.

---

## 5. Deploy do Frontend (Vercel / Cloudflare Pages / Appwrite Sites)

1. Configura as variáveis `VITE_APPWRITE_*` e `VITE_LEMONSQUEEZY_*` no teu fornecedor.
2. Build command: `npm run build` | Output directory: `dist`.
3. Os ficheiros `vercel.json` e `public/_redirects` já garantem o fallback SPA para todas as rotas (`/`, `/app`, `/login`, `/register`, `/reset-password`, `/pricing`, `/privacy`, `/terms`, `/q/*`).
