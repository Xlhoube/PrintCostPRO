# Guia de Configuração Cloud (Appwrite + Lemon Squeezy)

O **PrintCost Pro v4.3.1** funciona em **Modo Demo Local** imediatamente (sem configuração) e ativa **Autenticação Cloud, Sincronização Multi-Dispositivo, Equipas (Teams) e Faturação SaaS** assim que configurares o Appwrite.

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
   - **Licença Local (Pagamento Único — `10 €`)**: produto "Single payment" com **License Keys ativadas** (sem depender de conta Appwrite; recomenda-se limite de 5+ ativações por chave para troca de computador/browser).
   - **Cloud Pro (Subscrição com Appwrite Cloud)**: produto recorrente com 3 variantes:
     - **Trimestral** (`117 €/trimestre` — equivalente a `39 €/mês`)
     - **Semestral** (`204 €/semestre` — equivalente a `34 €/mês`, `-13%`)
     - **Anual** (`360 €/ano` — equivalente a `30 €/mês`, `-23%`)
2. Copia os links de checkout e portal de cliente para as variáveis públicas no `.env.local` e no painel da Vercel/Cloudflare Pages:
   - `VITE_LEMONSQUEEZY_LOCAL_LIFETIME_URL`
   - `VITE_LEMONSQUEEZY_CLOUD_QUARTERLY_URL`
   - `VITE_LEMONSQUEEZY_CLOUD_SEMIANNUAL_URL`
   - `VITE_LEMONSQUEEZY_CLOUD_ANNUAL_URL`
   - `VITE_BILLING_PORTAL_URL`
   - Opcionais para validação estrita da chave local: `VITE_LEMONSQUEEZY_LOCAL_STORE_ID`, `VITE_LEMONSQUEEZY_LOCAL_PRODUCT_ID`, `VITE_LEMONSQUEEZY_LOCAL_VARIANT_ID`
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

### Arranque a 0 €/mês (antes dos primeiros clientes pagantes)

- **Licença Local (0 € de servidor):** a validação da chave comunica diretamente com a API da Lemon Squeezy, sem depender de Appwrite ou custos fixos por utilizador.
- **Appwrite Cloud Free (2 Functions gratuitas):** publica primeiro apenas **`billing-webhook`** e **`public-quote-approval`**. Deixa o proxy servidor **`accounting-bridge`** para quando 2 ou mais subscritores Cloud Pro (`≥ 60 €/mês`) já cobrirem os custos fixos de **Appwrite Pro (~25 USD/mês)** + alojamento comercial (**~20 USD/mês**).
- **Alojamento Web:** se pretenderes manter `0 €/mês` para uso comercial antes da receita, o frontend SPA pode ser alojado gratuitamente em Cloudflare Pages; quando tiveres subscritores Cloud Pro, o plano Vercel Pro fica coberto pelos próprios clientes.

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
