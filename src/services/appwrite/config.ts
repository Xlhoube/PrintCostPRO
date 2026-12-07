export const APPWRITE_CONFIG = {
  endpoint: (import.meta.env.VITE_APPWRITE_ENDPOINT ?? '').trim(),
  projectId: (import.meta.env.VITE_APPWRITE_PROJECT_ID ?? '').trim(),
  databaseId: (import.meta.env.VITE_APPWRITE_DATABASE_ID ?? 'printcost_pro').trim(),
  collections: {
    workspaces: (import.meta.env.VITE_APPWRITE_COLLECTION_WORKSPACES ?? 'workspaces').trim(),
    catalogItems: (import.meta.env.VITE_APPWRITE_COLLECTION_CATALOG ?? 'catalog_items').trim(),
    clients: (import.meta.env.VITE_APPWRITE_COLLECTION_CLIENTS ?? 'clients').trim(),
    quotes: (import.meta.env.VITE_APPWRITE_COLLECTION_QUOTES ?? 'quotes').trim(),
    publicQuotes: (import.meta.env.VITE_APPWRITE_COLLECTION_PUBLIC_QUOTES ?? 'public_quotes').trim(),
  },
  buckets: {
    companyLogos: (import.meta.env.VITE_APPWRITE_BUCKET_LOGOS ?? 'company_logos').trim(),
  },
  publicQuoteFunctionUrl: (import.meta.env.VITE_APPWRITE_PUBLIC_QUOTE_FUNCTION_URL ?? '').trim(),
};

export const BILLING_CONFIG = {
  soloMonthlyUrl: (import.meta.env.VITE_LEMONSQUEEZY_SOLO_MONTHLY_URL ?? '').trim(),
  soloAnnualUrl: (import.meta.env.VITE_LEMONSQUEEZY_SOLO_ANNUAL_URL ?? '').trim(),
  proMonthlyUrl: (import.meta.env.VITE_LEMONSQUEEZY_PRO_MONTHLY_URL ?? '').trim(),
  proAnnualUrl: (import.meta.env.VITE_LEMONSQUEEZY_PRO_ANNUAL_URL ?? '').trim(),
  foundingAnnualUrl: (import.meta.env.VITE_LEMONSQUEEZY_FOUNDING_URL ?? '').trim(),
  customerPortalUrl: (import.meta.env.VITE_BILLING_PORTAL_URL ?? '').trim(),
};

export function isAppwriteConfigured(): boolean {
  return Boolean(APPWRITE_CONFIG.endpoint && APPWRITE_CONFIG.projectId);
}
