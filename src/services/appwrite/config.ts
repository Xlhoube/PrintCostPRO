export const APPWRITE_CONFIG = {
  endpoint: (import.meta.env.VITE_APPWRITE_ENDPOINT ?? '').trim(),
  projectId: (import.meta.env.VITE_APPWRITE_PROJECT_ID ?? '').trim(),
  databaseId: (import.meta.env.VITE_APPWRITE_DATABASE_ID ?? 'printcost_pro').trim(),
  collections: {
    workspaces: (import.meta.env.VITE_APPWRITE_COLLECTION_WORKSPACES ?? 'workspaces').trim(),
    workspaceBilling: (import.meta.env.VITE_APPWRITE_COLLECTION_WORKSPACE_BILLING ?? 'workspace_billing').trim(),
    catalogItems: (import.meta.env.VITE_APPWRITE_COLLECTION_CATALOG ?? 'catalog_items').trim(),
    clients: (import.meta.env.VITE_APPWRITE_COLLECTION_CLIENTS ?? 'clients').trim(),
    quotes: (import.meta.env.VITE_APPWRITE_COLLECTION_QUOTES ?? 'quotes').trim(),
    publicQuotes: (import.meta.env.VITE_APPWRITE_COLLECTION_PUBLIC_QUOTES ?? 'public_quotes').trim(),
    supportTickets: (import.meta.env.VITE_APPWRITE_COLLECTION_SUPPORT_TICKETS ?? 'support_tickets').trim(),
    pushSubscriptions: (import.meta.env.VITE_APPWRITE_COLLECTION_PUSH_SUBSCRIPTIONS ?? 'push_subscriptions').trim(),
  },
  buckets: {
    companyLogos: (import.meta.env.VITE_APPWRITE_BUCKET_LOGOS ?? 'company_logos').trim(),
  },
  publicQuoteFunctionUrl: (import.meta.env.VITE_APPWRITE_PUBLIC_QUOTE_FUNCTION_URL ?? '').trim(),
  accountingBridgeFunctionUrl: (import.meta.env.VITE_APPWRITE_ACCOUNTING_BRIDGE_FUNCTION_URL ?? '').trim(),
};

export const PUSH_CONFIG = {
  vapidPublicKey: (import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '').trim(),
};

export const SUPPORT_CONFIG = {
  email: (import.meta.env.VITE_SUPPORT_EMAIL ?? 'suporte@printcostpro.com').trim(),
  whatsapp: (import.meta.env.VITE_SUPPORT_WHATSAPP ?? '').trim(),
  // Rule 16: never expose private webhook URLs via VITE_* client environment variables.
  webhookUrl: '',
};

export const BILLING_CONFIG = {
  localLifetimeUrl: (import.meta.env.VITE_LEMONSQUEEZY_LOCAL_LIFETIME_URL ?? '').trim(),
  cloudQuarterlyUrl: (import.meta.env.VITE_LEMONSQUEEZY_CLOUD_QUARTERLY_URL ?? '').trim(),
  cloudSemiannualUrl: (import.meta.env.VITE_LEMONSQUEEZY_CLOUD_SEMIANNUAL_URL ?? '').trim(),
  cloudAnnualUrl: (import.meta.env.VITE_LEMONSQUEEZY_CLOUD_ANNUAL_URL ?? '').trim(),
  customerPortalUrl: (import.meta.env.VITE_BILLING_PORTAL_URL ?? '').trim(),
  licenseApiBaseUrl: (
    import.meta.env.VITE_LEMONSQUEEZY_LICENSE_API_URL ?? 'https://api.lemonsqueezy.com/v1/licenses'
  ).trim(),
  localLicenseStoreId: (import.meta.env.VITE_LEMONSQUEEZY_LOCAL_STORE_ID ?? '').trim(),
  localLicenseProductId: (import.meta.env.VITE_LEMONSQUEEZY_LOCAL_PRODUCT_ID ?? '').trim(),
  localLicenseVariantId: (import.meta.env.VITE_LEMONSQUEEZY_LOCAL_VARIANT_ID ?? '').trim(),
};

export function isAppwriteConfigured(): boolean {
  return Boolean(APPWRITE_CONFIG.endpoint && APPWRITE_CONFIG.projectId);
}
