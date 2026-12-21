import type {
  AccountingBridgeConfig,
  AccountingProviderPreset,
  CompanyProfile,
  Language,
  SavedQuote,
} from '@/types';
import { UNITS } from '@/i18n/constants';

export const ACCOUNTING_BRIDGE_STORAGE_KEY = 'printcost_accounting_bridge_v1';
export const ACCOUNTING_LOGS_STORAGE_KEY = 'printcost_accounting_logs_v1';

export const DEFAULT_ACCOUNTING_BRIDGE_CONFIG: AccountingBridgeConfig = {
  enabled: false,
  providerPreset: 'make',
  webhookUrl: '',
  signingSecret: '',
  customHeaderName: '',
  customHeaderValue: '',
  autoSyncOnApproved: false,
  includeInternalNotes: false,
};

export interface AccountingProviderMeta {
  id: AccountingProviderPreset;
  label: string;
  hint: Record<Language, string>;
}

export const ACCOUNTING_PROVIDER_PRESETS: AccountingProviderMeta[] = [
  {
    id: 'make',
    label: 'Make (Integromat)',
    hint: {
      pt: 'Crie um cenário com "Custom Webhook" e ligue ao módulo do seu software (Moloni, InvoiceXpress, Vendus, TOConline, etc.).',
      en: 'Create a scenario with "Custom Webhook" and connect it to your accounting module (Moloni, InvoiceXpress, Vendus, etc.).',
      fr: 'Créez un scénario avec "Custom Webhook" et connectez-le au module de votre logiciel comptable.',
      es: 'Cree un escenario con "Custom Webhook" y conéctelo al módulo de su software de facturación.',
    },
  },
  {
    id: 'zapier',
    label: 'Zapier',
    hint: {
      pt: 'Use o trigger "Webhooks by Zapier — Catch Hook" e mapeie os campos do JSON para criar faturas ou rascunhos.',
      en: 'Use the "Webhooks by Zapier — Catch Hook" trigger and map the JSON fields to create invoices or drafts.',
      fr: 'Utilisez le déclencheur "Webhooks by Zapier — Catch Hook" et mappez les champs JSON vers votre outil.',
      es: 'Use el disparador "Webhooks by Zapier — Catch Hook" y mapee los campos JSON para crear facturas o borradores.',
    },
  },
  {
    id: 'n8n',
    label: 'n8n (Self-hosted / Cloud)',
    hint: {
      pt: 'Adicione um nó "Webhook" (POST) no n8n e encaminhe para a API REST do seu ERP ou software de faturação.',
      en: 'Add a "Webhook" (POST) node in n8n and forward the payload to your ERP or invoicing REST API.',
      fr: 'Ajoutez un nœud "Webhook" (POST) dans n8n et transmettez vers l\'API REST de votre ERP.',
      es: 'Añada un nodo "Webhook" (POST) en n8n y reenvíe los datos a la API REST de su ERP.',
    },
  },
  {
    id: 'moloni',
    label: 'Moloni',
    hint: {
      pt: 'Recomendado: ligue via Make/n8n/Zapier recebendo este webhook e chamando a API do Moloni (createDocument / draft).',
      en: 'Recommended: connect via Make/n8n/Zapier receiving this webhook and calling the Moloni API (draft document).',
      fr: 'Recommandé : connectez via Make/n8n/Zapier en appelant l\'API Moloni pour créer un brouillon.',
      es: 'Recomendado: conecte vía Make/n8n/Zapier llamando a la API de Moloni para crear un borrador.',
    },
  },
  {
    id: 'invoicexpress',
    label: 'InvoiceXpress',
    hint: {
      pt: 'Recomendado: use Make/n8n/Zapier com este webhook e crie automaticamente um rascunho de fatura via API InvoiceXpress.',
      en: 'Recommended: use Make/n8n/Zapier with this webhook to automatically create an InvoiceXpress draft invoice.',
      fr: 'Recommandé : utilisez Make/n8n/Zapier avec ce webhook pour créer un brouillon dans InvoiceXpress.',
      es: 'Recomendado: use Make/n8n/Zapier con este webhook para crear un borrador en InvoiceXpress.',
    },
  },
  {
    id: 'vendus',
    label: 'Vendus',
    hint: {
      pt: 'Recomendado: receba o webhook no Make/n8n/Zapier e crie um documento de rascunho na API do Vendus.',
      en: 'Recommended: receive this webhook in Make/n8n/Zapier and create a draft document in the Vendus API.',
      fr: 'Recommandé : recevez ce webhook dans Make/n8n/Zapier et créez un brouillon via l\'API Vendus.',
      es: 'Recomendado: reciba el webhook en Make/n8n/Zapier y cree un borrador en la API de Vendus.',
    },
  },
  {
    id: 'toconline',
    label: 'TOConline',
    hint: {
      pt: 'Recomendado: encaminhe via n8n/Make para o endpoint de vendas/faturas do TOConline usando o token OAuth no servidor.',
      en: 'Recommended: route through n8n/Make to the TOConline sales endpoint keeping OAuth tokens on the server.',
      fr: 'Recommandé : transmettez via n8n/Make vers l\'API TOConline en gardant les jetons OAuth côté serveur.',
      es: 'Recomendado: reenvíe mediante n8n/Make a la API de TOConline manteniendo los tokens OAuth en el servidor.',
    },
  },
  {
    id: 'phc_primavera',
    label: 'PHC / Primavera ERP',
    hint: {
      pt: 'Ligue ao seu middleware/n8n interno ou API gateway HTTPS que converte este JSON em encomenda ou fatura no ERP.',
      en: 'Connect to your internal middleware/n8n or HTTPS API gateway that converts this JSON into an ERP order or invoice.',
      fr: 'Connectez à votre passerelle HTTPS/n8n interne convertissant ce JSON en commande ou facture ERP.',
      es: 'Conecte a su middleware/n8n interno o pasarela HTTPS que convierta este JSON en pedido o factura ERP.',
    },
  },
  {
    id: 'generic_webhook',
    label: 'Generic Webhook (HTTPS)',
    hint: {
      pt: 'Qualquer endpoint HTTPS capaz de receber POST em JSON (assinado com HMAC-SHA256 opcional).',
      en: 'Any HTTPS endpoint capable of receiving JSON POST requests (optionally signed with HMAC-SHA256).',
      fr: 'Tout point de terminaison HTTPS acceptant un POST JSON (signature HMAC-SHA256 optionnelle).',
      es: 'Cualquier endpoint HTTPS capaz de recibir peticiones POST JSON (firma HMAC-SHA256 opcional).',
    },
  },
];

export function validateWebhookUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol === 'https:') return true;
  if (
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
  ) {
    return true;
  }
  return false;
}

export async function computeHmacSha256Hex(
  payloadString: string,
  secret: string
): Promise<string> {
  const encoder = new TextEncoder();
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuffer = await globalThis.crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(payloadString)
  );
  return Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateSigningSecret(): string {
  const bytes = new Uint8Array(24);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function roundMoney(value: number): number {
  return Number((Number.isFinite(value) ? value : 0).toFixed(2));
}

export interface AccountingWebhookLineItem {
  lineNumber: number;
  itemId: string;
  description: string;
  quantity: number;
  unit: string;
  width: number;
  height: number;
  areaM2: number;
  substrateType: string;
  doubleSided: boolean;
  unitPriceExTax: number;
  lineSubtotalExTax: number;
  discountPct: number;
  netSubtotalExTax: number;
  taxRatePct: number;
  taxAmount: number;
  lineTotalIncTax: number;
  estimatedCostTotal: number;
  estimatedProfit: number;
}

export interface AccountingWebhookPayload {
  schemaVersion: '1.0';
  event: 'quote.approved' | 'quote.manual_sync' | 'bridge.test';
  sentAt: string;
  source: 'printcost-pro';
  providerPreset: AccountingProviderPreset;
  document: {
    id: string;
    quoteNumber: string;
    status: string;
    currency: string;
    createdAt: string;
    validUntil: string;
    approvedAt?: string | null;
    approvedByName?: string | null;
    clientNotes?: string;
    internalNotes?: string;
  };
  issuer: {
    name: string;
    taxId: string;
    address: string;
    email: string;
    phone: string;
    iban: string;
  };
  customer: {
    id: string | null;
    name: string;
    taxId: string;
    email: string;
    phone: string;
  };
  totals: {
    grossSubtotalExTax: number;
    discountPct: number;
    discountAmount: number;
    subtotalExTax: number;
    taxRatePct: number;
    taxAmount: number;
    totalIncTax: number;
    totalCost: number;
    totalProfit: number;
    marginPct: number;
  };
  lines: AccountingWebhookLineItem[];
}

export function buildAccountingWebhookPayload(params: {
  quote: SavedQuote;
  companyProfile: CompanyProfile;
  event: 'quote.approved' | 'quote.manual_sync';
  providerPreset: AccountingProviderPreset;
  includeInternalNotes: boolean;
}): AccountingWebhookPayload {
  const { quote, companyProfile, event, providerPreset, includeInternalNotes } = params;
  const { draft, snapshot } = quote;
  const discountPct = Number.isFinite(snapshot.clientDiscountPct)
    ? snapshot.clientDiscountPct
    : 0;
  const taxRatePct = Number.isFinite(snapshot.taxRate) ? snapshot.taxRate : 0;

  const lines: AccountingWebhookLineItem[] = snapshot.items.map((itemCalc, index) => {
    const draftItem = draft.items.find((d) => d.id === itemCalc.itemId) ?? draft.items[index];
    const unitShort = UNITS[itemCalc.unit]?.defaultUnit ?? itemCalc.unit;
    const qty = Math.max(0, itemCalc.piecesSold);
    const lineSubtotalExTax = roundMoney(itemCalc.pricing.totalSalePrice);
    const discountFactor = 1 - Math.min(100, Math.max(0, discountPct)) / 100;
    const netSubtotalExTax = roundMoney(lineSubtotalExTax * discountFactor);
    const taxAmount = roundMoney(netSubtotalExTax * (taxRatePct / 100));
    const lineTotalIncTax = roundMoney(netSubtotalExTax + taxAmount);

    return {
      lineNumber: index + 1,
      itemId: itemCalc.itemId,
      description:
        itemCalc.name?.trim() || draftItem?.name?.trim() || `Item #${index + 1}`,
      quantity: qty,
      unit: unitShort,
      width: itemCalc.width,
      height: itemCalc.height,
      areaM2: Number(itemCalc.printedAreaM2.toFixed(3)),
      substrateType: itemCalc.substrateType,
      doubleSided: itemCalc.doubleSided,
      unitPriceExTax: roundMoney(itemCalc.pricing.unitSalePrice),
      lineSubtotalExTax,
      discountPct,
      netSubtotalExTax,
      taxRatePct,
      taxAmount,
      lineTotalIncTax,
      estimatedCostTotal: roundMoney(itemCalc.costs.total),
      estimatedProfit: roundMoney(itemCalc.pricing.totalProfit),
    };
  });

  const document: AccountingWebhookPayload['document'] = {
    id: quote.id,
    quoteNumber: quote.quoteNumber,
    status: quote.status,
    currency: quote.currency,
    createdAt: quote.createdAt,
    validUntil: quote.validUntil,
    approvedAt: quote.approvedAt ?? null,
    approvedByName: quote.approvedByName ?? null,
    clientNotes: draft.clientNotes?.trim() || undefined,
  };

  if (includeInternalNotes && draft.internalNotes?.trim()) {
    document.internalNotes = draft.internalNotes.trim();
  }

  return {
    schemaVersion: '1.0',
    event,
    sentAt: new Date().toISOString(),
    source: 'printcost-pro',
    providerPreset,
    document,
    issuer: {
      name: companyProfile.name.trim(),
      taxId: companyProfile.taxId.trim(),
      address: companyProfile.address.trim(),
      email: companyProfile.email.trim(),
      phone: companyProfile.phone.trim(),
      iban: companyProfile.iban.trim(),
    },
    customer: {
      id: draft.clientId ?? null,
      name: draft.clientName.trim(),
      taxId: draft.clientTaxId.trim(),
      email: draft.clientEmail.trim(),
      phone: draft.clientPhone.trim(),
    },
    totals: {
      grossSubtotalExTax: roundMoney(snapshot.grossSalePrice),
      discountPct,
      discountAmount: roundMoney(snapshot.clientDiscountAmount),
      subtotalExTax: roundMoney(snapshot.totalSalePrice),
      taxRatePct,
      taxAmount: roundMoney(snapshot.taxAmount),
      totalIncTax: roundMoney(snapshot.totalPriceWithTax),
      totalCost: roundMoney(snapshot.totalCost),
      totalProfit: roundMoney(snapshot.totalProfit),
      marginPct: Number(snapshot.margin.toFixed(2)),
    },
    lines,
  };
}

export function buildAccountingTestPayload(params: {
  companyProfile: CompanyProfile;
  providerPreset: AccountingProviderPreset;
}): AccountingWebhookPayload {
  const now = new Date().toISOString();
  return {
    schemaVersion: '1.0',
    event: 'bridge.test',
    sentAt: now,
    source: 'printcost-pro',
    providerPreset: params.providerPreset,
    document: {
      id: 'test-quote-001',
      quoteNumber: 'ORC-TEST-0001',
      status: 'approved',
      currency: 'EUR',
      createdAt: now,
      validUntil: now,
      clientNotes: 'Test payload sent from PrintCost Pro Accounting Bridge.',
    },
    issuer: {
      name: params.companyProfile.name.trim() || 'PrintCost Pro Demo',
      taxId: params.companyProfile.taxId.trim(),
      address: params.companyProfile.address.trim(),
      email: params.companyProfile.email.trim(),
      phone: params.companyProfile.phone.trim(),
      iban: params.companyProfile.iban.trim(),
    },
    customer: {
      id: null,
      name: 'Demo Client Lda',
      taxId: '500000000',
      email: 'cliente@exemplo.pt',
      phone: '+351 900 000 000',
    },
    totals: {
      grossSubtotalExTax: 100,
      discountPct: 0,
      discountAmount: 0,
      subtotalExTax: 100,
      taxRatePct: 23,
      taxAmount: 23,
      totalIncTax: 123,
      totalCost: 60,
      totalProfit: 40,
      marginPct: 40,
    },
    lines: [
      {
        lineNumber: 1,
        itemId: 'test-item-1',
        description: 'Vinil Monomérico 100×100 cm',
        quantity: 2,
        unit: 'cm',
        width: 100,
        height: 100,
        areaM2: 2,
        substrateType: 'roll',
        doubleSided: false,
        unitPriceExTax: 50,
        lineSubtotalExTax: 100,
        discountPct: 0,
        netSubtotalExTax: 100,
        taxRatePct: 23,
        taxAmount: 23,
        lineTotalIncTax: 123,
        estimatedCostTotal: 60,
        estimatedProfit: 40,
      },
    ],
  };
}

export interface DispatchAccountingResult {
  ok: boolean;
  httpStatus?: number;
  message: string;
}

export async function dispatchAccountingWebhook(params: {
  config: AccountingBridgeConfig;
  payload: AccountingWebhookPayload;
  functionUrl?: string;
  authJwt?: string | null;
}): Promise<DispatchAccountingResult> {
  const { config, payload, functionUrl } = params;
  const webhookUrl = config.webhookUrl.trim();

  if (!validateWebhookUrl(webhookUrl)) {
    return { ok: false, message: 'Invalid webhook URL (HTTPS required).' };
  }

  const proxyUrl = (functionUrl ?? '').trim();

  try {
    if (proxyUrl) {
      let jwt = params.authJwt ?? null;
      if (params.authJwt === undefined) {
        const { createAppwriteJwt } = await import('@/services/appwrite/client');
        jwt = await createAppwriteJwt();
      }
      if (!jwt) {
        return { ok: false, message: 'auth_required' };
      }

      const res = await fetch(proxyUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${jwt}`,
        },
        body: JSON.stringify({
          webhookUrl,
          payload,
          event: payload.event,
          signingSecret: config.signingSecret.trim(),
          customHeaderName: config.customHeaderName.trim(),
          customHeaderValue: config.customHeaderValue.trim(),
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        httpStatus?: number;
        error?: string;
      } | null;

      if (res.ok && data?.ok) {
        return {
          ok: true,
          httpStatus: data.httpStatus ?? res.status,
          message: `HTTP ${data.httpStatus ?? res.status}`,
        };
      }

      return {
        ok: false,
        httpStatus: data?.httpStatus ?? res.status,
        message: data?.error || `HTTP ${data?.httpStatus ?? res.status}`,
      };
    }

    const serialized = JSON.stringify(payload);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-PrintCost-Event': payload.event,
      'X-PrintCost-Timestamp': new Date().toISOString(),
    };

    const secret = config.signingSecret.trim();
    if (secret && globalThis.crypto?.subtle) {
      const hex = await computeHmacSha256Hex(serialized, secret);
      headers['X-PrintCost-Signature'] = `sha256=${hex}`;
    }

    const customName = config.customHeaderName.trim();
    const customValue = config.customHeaderValue.trim();
    if (customName && customValue && /^[A-Za-z0-9-]+$/.test(customName)) {
      headers[customName] = customValue;
    }

    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers,
      body: serialized,
    });

    if (res.ok) {
      return {
        ok: true,
        httpStatus: res.status,
        message: `HTTP ${res.status}`,
      };
    }

    return {
      ok: false,
      httpStatus: res.status,
      message: `HTTP ${res.status}`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Network or CORS error';
    return { ok: false, message };
  }
}
