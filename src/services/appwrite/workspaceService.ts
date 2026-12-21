import { ID, Permission, Query, Role, type Models } from 'appwrite';
import type {
  AuthUser,
  BusinessSettings,
  ClientRecord,
  CompanyProfile,
  LogisticsCatalog,
  MachineProfile,
  MaterialsCatalog,
  PlanTier,
  SavedQuote,
  SubscriptionStatus,
  TeamMember,
  UserPreferences,
  WorkspaceMeta,
} from '@/types';
import {
  createDefaultBusinessSettings,
  createDefaultCompanyProfile,
  createDefaultLogistics,
  createDefaultMachines,
  createDefaultMaterials,
} from '@/data/defaultCatalog';
import { normalizeQuoteDraft } from '@/utils/migration';
import { calculateQuote } from '@/engine/calculator';
import { normalizePlanTier } from '@/engine/plans';
import { APPWRITE_CONFIG } from './config';
import { getAppwriteServices } from './client';

type CatalogCategory =
  | 'vinil'
  | 'chapas'
  | 'laminacao'
  | 'tinta'
  | 'acabamentos'
  | 'extras'
  | 'shipping'
  | 'packaging'
  | 'machine';

interface WorkspaceDoc extends Models.Document {
  name: string;
  ownerId: string;
  teamId: string;
  plan: string;
  planStatus: string;
  trialEndsAt: string | null;
  validUntil: string | null;
  subscriptionId: string | null;
  customerPortalUrl: string | null;
  companyProfileJson?: string;
  businessSettingsJson?: string;
  preferencesJson?: string;
}

interface CatalogDoc extends Models.Document {
  workspaceId: string;
  itemId: string;
  category: string;
  payloadJson: string;
}

interface ClientDoc extends Models.Document {
  workspaceId: string;
  clientId: string;
  name: string;
  company?: string;
  tier?: string;
  payloadJson: string;
}

interface QuoteDoc extends Models.Document {
  workspaceId: string;
  quoteId: string;
  quoteNumber: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  payloadJson: string;
}

export interface CloudWorkspaceSnapshot {
  workspace: WorkspaceMeta;
  companyProfile: CompanyProfile;
  businessSettings: BusinessSettings;
  preferences: Partial<UserPreferences>;
  materials: MaterialsCatalog;
  logistics: LogisticsCatalog;
  machines: MachineProfile[];
  clients: ClientRecord[];
  quotes: SavedQuote[];
  hasCatalogDocs: boolean;
}

interface WorkspaceBillingDoc extends Models.Document {
  workspaceId: string;
  ownerId: string;
  teamId: string;
  plan: string;
  planStatus: string;
  trialEndsAt: string | null;
  validUntil: string | null;
  subscriptionId: string | null;
  customerPortalUrl: string | null;
  updatedAt: string;
}

const catalogDocIds = new Map<string, string>(); // key: `${workspaceId}:${category}:${itemId}`
const catalogPayloadHashes = new Map<string, string>(); // key -> last synced JSON payload
const catalogSyncChains = new Map<string, Promise<void>>(); // workspaceId -> serialized sync chain
const clientDocIds = new Map<string, string>(); // key: `${workspaceId}:${clientId}`
const quoteDocIds = new Map<string, string>(); // key: `${workspaceId}:${quoteId}`

export function clearWorkspaceCloudCaches(): void {
  catalogDocIds.clear();
  catalogPayloadHashes.clear();
  catalogSyncChains.clear();
  clientDocIds.clear();
  quoteDocIds.clear();
}

async function listAllDocuments<T extends Models.Document>(
  databases: NonNullable<ReturnType<typeof getAppwriteServices>>['databases'],
  databaseId: string,
  collectionId: string,
  baseQueries: string[],
  maxPages = 20
): Promise<T[]> {
  const all: T[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < maxPages; page += 1) {
    const queries = [...baseQueries, Query.limit(100)];
    if (cursor) {
      queries.push(Query.cursorAfter(cursor));
    }
    const res = await databases.listDocuments<T>({
      databaseId,
      collectionId,
      queries,
    });
    all.push(...res.documents);
    if (res.documents.length < 100) break;
    cursor = res.documents[res.documents.length - 1].$id;
  }
  return all;
}

function workspacePermissions(teamId: string, ownerId: string): string[] {
  return [
    Permission.read(Role.team(teamId)),
    Permission.read(Role.user(ownerId)),
    Permission.update(Role.team(teamId, 'owner')),
    Permission.update(Role.team(teamId, 'admin')),
    Permission.update(Role.user(ownerId)),
    Permission.delete(Role.user(ownerId)),
  ];
}

function teamPermissions(teamId: string): string[] {
  return [
    Permission.read(Role.team(teamId)),
    Permission.update(Role.team(teamId)),
    Permission.delete(Role.team(teamId, 'owner')),
    Permission.delete(Role.team(teamId, 'admin')),
  ];
}

export const ACTIVE_WORKSPACE_STORAGE_KEY = 'pcp_v4_active_workspace_id';
export const PENDING_TEAM_STORAGE_KEY = 'pcp_v4_pending_team_id';

export type AuthoritativeBillingResult =
  | { status: 'found'; doc: WorkspaceBillingDoc }
  | { status: 'missing' }
  | { status: 'unavailable' };

async function fetchAuthoritativeBilling(
  workspaceId: string
): Promise<AuthoritativeBillingResult> {
  const services = getAppwriteServices();
  if (!services) return { status: 'unavailable' };
  try {
    const res = await services.databases.listDocuments<WorkspaceBillingDoc>({
      databaseId: APPWRITE_CONFIG.databaseId,
      collectionId: APPWRITE_CONFIG.collections.workspaceBilling,
      queries: [Query.equal('workspaceId', workspaceId), Query.limit(1)],
    });
    const doc = res.documents[0];
    return doc ? { status: 'found', doc } : { status: 'missing' };
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? Number((err as { code?: unknown }).code)
        : 0;
    const type =
      typeof err === 'object' && err !== null && 'type' in err
        ? String((err as { type?: unknown }).type)
        : '';
    if (code === 404 || type === 'collection_not_found') {
      return { status: 'unavailable' };
    }
    return { status: 'missing' };
  }
}

export function resolveAuthoritativeWorkspaceBilling(
  ws: WorkspaceMeta,
  wsCreatedAt: string | undefined,
  billingResult: AuthoritativeBillingResult,
  now: Date = new Date()
): WorkspaceMeta {
  if (billingResult.status === 'found') {
    const billing = billingResult.doc;
    return {
      ...ws,
      plan: toPlanTier(billing.plan),
      planStatus: toSubscriptionStatus(billing.planStatus),
      trialEndsAt: billing.trialEndsAt ?? null,
      validUntil: billing.validUntil ?? null,
      subscriptionId: billing.subscriptionId ?? null,
      customerPortalUrl: billing.customerPortalUrl ?? null,
    };
  }

  const createdMs = wsCreatedAt ? Date.parse(wsCreatedAt) : Number.NaN;
  const DAY_MS = 86_400_000;

  if (billingResult.status === 'missing') {
    // Never trust client-writable billing columns on `workspaces` when `workspace_billing` exists.
    const anchorMs = Number.isFinite(createdMs) ? createdMs : now.getTime();
    const trialEndMs = anchorMs + 14 * DAY_MS;
    return {
      ...ws,
      plan: 'free',
      planStatus: now.getTime() <= trialEndMs ? 'trialing' : 'expired',
      trialEndsAt: new Date(trialEndMs).toISOString(),
      validUntil: null,
      subscriptionId: null,
      customerPortalUrl: null,
    };
  }

  // Legacy fallback only when workspace_billing collection is not yet provisioned (404).
  if (ws.planStatus === 'trialing' && Number.isFinite(createdMs)) {
    const maxTrialEndMs = createdMs + 15 * DAY_MS;
    const currentTrialEndMs = ws.trialEndsAt ? Date.parse(ws.trialEndsAt) : Number.NaN;
    if (!Number.isFinite(currentTrialEndMs) || currentTrialEndMs > maxTrialEndMs) {
      return {
        ...ws,
        trialEndsAt: new Date(maxTrialEndMs).toISOString(),
      };
    }
  }
  return ws;
}

export function setActiveWorkspaceId(workspaceId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACTIVE_WORKSPACE_STORAGE_KEY, workspaceId);
  } catch {
    // ignore
  }
}

export async function listUserWorkspaces(): Promise<WorkspaceMeta[]> {
  const services = getAppwriteServices();
  if (!services) return [];
  const res = await services.databases.listDocuments<WorkspaceDoc>({
    databaseId: APPWRITE_CONFIG.databaseId,
    collectionId: APPWRITE_CONFIG.collections.workspaces,
    queries: [Query.limit(25)],
  });
  return res.documents.map(mapWorkspaceDoc);
}

function safeJsonParse<T>(raw: string | undefined | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function toPlanTier(val: string | undefined): PlanTier {
  return normalizePlanTier(val);
}

function toSubscriptionStatus(val: string | undefined): SubscriptionStatus {
  if (val === 'active' || val === 'trialing' || val === 'past_due' || val === 'canceled' || val === 'expired') {
    return val;
  }
  return 'trialing';
}

function mapWorkspaceDoc(doc: WorkspaceDoc): WorkspaceMeta {
  return {
    id: doc.$id,
    name: doc.name || 'PrintCost Studio',
    ownerId: doc.ownerId,
    teamId: doc.teamId,
    plan: toPlanTier(doc.plan),
    planStatus: toSubscriptionStatus(doc.planStatus),
    trialEndsAt: doc.trialEndsAt ?? null,
    validUntil: doc.validUntil ?? null,
    subscriptionId: doc.subscriptionId ?? null,
    customerPortalUrl: doc.customerPortalUrl ?? null,
  };
}

export async function getOrCreateWorkspace(
  user: AuthUser
): Promise<{ workspace: WorkspaceMeta; isNew: boolean }> {
  const services = getAppwriteServices();
  if (!services) {
    throw new Error('Appwrite is not configured.');
  }

  const { databases, teams } = services;
  const dbId = APPWRITE_CONFIG.databaseId;
  const wsCol = APPWRITE_CONFIG.collections.workspaces;

  // Check workspaces visible to current user via Team membership or ownerId
  const existing = await databases.listDocuments<WorkspaceDoc>({
    databaseId: dbId,
    collectionId: wsCol,
    queries: [Query.limit(10)],
  });

  if (existing.documents.length > 0) {
    let selectedDoc = existing.documents[0];
    if (typeof window !== 'undefined') {
      let pendingTeamId: string | null = null;
      let savedWorkspaceId: string | null = null;
      try {
        pendingTeamId = window.sessionStorage.getItem(PENDING_TEAM_STORAGE_KEY);
        savedWorkspaceId = window.localStorage.getItem(ACTIVE_WORKSPACE_STORAGE_KEY);
      } catch {
        // ignore storage errors
      }
      const pendingMatch = pendingTeamId
        ? existing.documents.find((d) => d.teamId === pendingTeamId)
        : undefined;
      if (pendingMatch) {
        selectedDoc = pendingMatch;
        setActiveWorkspaceId(pendingMatch.$id);
        try {
          window.sessionStorage.removeItem(PENDING_TEAM_STORAGE_KEY);
        } catch {
          // ignore
        }
      } else if (savedWorkspaceId) {
        const savedMatch = existing.documents.find((d) => d.$id === savedWorkspaceId);
        if (savedMatch) {
          selectedDoc = savedMatch;
        }
      }
    }
    const ws = mapWorkspaceDoc(selectedDoc);
    const billing = await fetchAuthoritativeBilling(ws.id);
    return {
      workspace: resolveAuthoritativeWorkspaceBilling(ws, selectedDoc.$createdAt, billing),
      isNew: false,
    };
  }

  // Create user's personal/studio Team first for multi-user access control
  const teamName = user.name ? `${user.name} Studio` : 'PrintCost Studio';
  const team = await teams.create({
    teamId: ID.unique(),
    name: teamName,
  });

  const trialEnds = new Date();
  trialEnds.setDate(trialEnds.getDate() + 14);

  const doc = await databases.createDocument<WorkspaceDoc>({
    databaseId: dbId,
    collectionId: wsCol,
    documentId: ID.unique(),
    data: {
      name: teamName,
      ownerId: user.id,
      teamId: team.$id,
      plan: 'free',
      planStatus: 'trialing',
      trialEndsAt: trialEnds.toISOString(),
      validUntil: null,
      subscriptionId: null,
      customerPortalUrl: null,
      companyProfileJson: JSON.stringify(createDefaultCompanyProfile()),
      businessSettingsJson: JSON.stringify(createDefaultBusinessSettings()),
      preferencesJson: JSON.stringify({ lang: 'pt', unit: 'cm', currency: 'EUR', theme: 'light' }),
    },
    permissions: workspacePermissions(team.$id, user.id),
  });

  return { workspace: mapWorkspaceDoc(doc), isNew: true };
}

export async function loadWorkspaceSnapshot(workspaceId: string): Promise<CloudWorkspaceSnapshot> {
  const services = getAppwriteServices();
  if (!services) {
    throw new Error('Appwrite is not configured.');
  }

  const { databases } = services;
  const dbId = APPWRITE_CONFIG.databaseId;

  const [wsDoc, catalogDocs, clientDocs, quoteDocs] = await Promise.all([
    databases.getDocument<WorkspaceDoc>({
      databaseId: dbId,
      collectionId: APPWRITE_CONFIG.collections.workspaces,
      documentId: workspaceId,
    }),
    listAllDocuments<CatalogDoc>(
      databases,
      dbId,
      APPWRITE_CONFIG.collections.catalogItems,
      [Query.equal('workspaceId', workspaceId)]
    ),
    listAllDocuments<ClientDoc>(
      databases,
      dbId,
      APPWRITE_CONFIG.collections.clients,
      [Query.equal('workspaceId', workspaceId)]
    ),
    listAllDocuments<QuoteDoc>(
      databases,
      dbId,
      APPWRITE_CONFIG.collections.quotes,
      [Query.equal('workspaceId', workspaceId), Query.orderDesc('updatedAt')]
    ),
  ]);

  const billingResult = await fetchAuthoritativeBilling(workspaceId);
  const workspace = resolveAuthoritativeWorkspaceBilling(
    mapWorkspaceDoc(wsDoc),
    wsDoc.$createdAt,
    billingResult
  );
  const companyProfile = safeJsonParse<CompanyProfile>(
    wsDoc.companyProfileJson,
    createDefaultCompanyProfile()
  );
  const businessSettings = safeJsonParse<BusinessSettings>(
    wsDoc.businessSettingsJson,
    createDefaultBusinessSettings()
  );
  const preferences = safeJsonParse<Partial<UserPreferences>>(wsDoc.preferencesJson, {});

  const materials: MaterialsCatalog = {
    vinil: [],
    chapas: [],
    laminacao: [],
    tinta: [],
    acabamentos: [],
    extras: [],
  };
  const logistics: LogisticsCatalog = {
    shipping: [],
    packaging: [],
  };
  const machines: MachineProfile[] = [];

  for (const doc of catalogDocs) {
    const key = `${workspaceId}:${doc.category}:${doc.itemId}`;
    catalogDocIds.set(key, doc.$id);
    catalogPayloadHashes.set(key, doc.payloadJson);
    const parsed = safeJsonParse<Record<string, unknown> | null>(doc.payloadJson, null);
    if (!parsed) continue;
    switch (doc.category as CatalogCategory) {
      case 'vinil':
        materials.vinil.push(parsed as unknown as MaterialsCatalog['vinil'][number]);
        break;
      case 'chapas':
        materials.chapas.push(parsed as unknown as MaterialsCatalog['chapas'][number]);
        break;
      case 'laminacao':
        materials.laminacao.push(parsed as unknown as MaterialsCatalog['laminacao'][number]);
        break;
      case 'tinta':
        materials.tinta.push(parsed as unknown as MaterialsCatalog['tinta'][number]);
        break;
      case 'acabamentos':
        materials.acabamentos.push(parsed as unknown as MaterialsCatalog['acabamentos'][number]);
        break;
      case 'extras':
        materials.extras.push(parsed as unknown as MaterialsCatalog['extras'][number]);
        break;
      case 'shipping':
        logistics.shipping.push(parsed as unknown as LogisticsCatalog['shipping'][number]);
        break;
      case 'packaging':
        logistics.packaging.push(parsed as unknown as LogisticsCatalog['packaging'][number]);
        break;
      case 'machine':
        machines.push(parsed as unknown as MachineProfile);
        break;
    }
  }

  const hasCatalogDocs = catalogDocs.length > 0;
  if (!hasCatalogDocs) {
    const defMat = createDefaultMaterials();
    const defLog = createDefaultLogistics();
    const defMac = createDefaultMachines();
    Object.assign(materials, defMat);
    Object.assign(logistics, defLog);
    machines.push(...defMac);
  }

  const clients: ClientRecord[] = [];
  for (const doc of clientDocs) {
    clientDocIds.set(`${workspaceId}:${doc.clientId}`, doc.$id);
    const parsed = safeJsonParse<ClientRecord | null>(doc.payloadJson, null);
    if (parsed) clients.push(parsed);
  }

  const quotes: SavedQuote[] = [];
  for (const doc of quoteDocs) {
    quoteDocIds.set(`${workspaceId}:${doc.quoteId}`, doc.$id);
    const parsed = safeJsonParse<SavedQuote | null>(doc.payloadJson, null);
    if (parsed) {
      const normalizedDraft = normalizeQuoteDraft(parsed.draft);
      quotes.push({
        ...parsed,
        draft: normalizedDraft,
        snapshot: parsed.snapshot ?? calculateQuote(normalizedDraft, materials, logistics, machines, businessSettings),
      });
    }
  }

  return {
    workspace,
    companyProfile,
    businessSettings,
    preferences,
    materials,
    logistics,
    machines,
    clients,
    quotes,
    hasCatalogDocs,
  };
}

export async function saveWorkspaceProfileAndSettings(
  workspaceId: string,
  data: {
    companyProfile?: CompanyProfile;
    businessSettings?: BusinessSettings;
    preferences?: UserPreferences;
  }
): Promise<void> {
  const services = getAppwriteServices();
  if (!services) return;

  const updatePayload: Record<string, string> = {};
  if (data.companyProfile !== undefined) {
    updatePayload.companyProfileJson = JSON.stringify(data.companyProfile);
  }
  if (data.businessSettings !== undefined) {
    updatePayload.businessSettingsJson = JSON.stringify(data.businessSettings);
  }
  if (data.preferences !== undefined) {
    updatePayload.preferencesJson = JSON.stringify(data.preferences);
  }

  if (Object.keys(updatePayload).length === 0) return;

  await services.databases.updateDocument({
    databaseId: APPWRITE_CONFIG.databaseId,
    collectionId: APPWRITE_CONFIG.collections.workspaces,
    documentId: workspaceId,
    data: updatePayload,
  });
}

async function runSerializedCatalogSync(
  workspaceId: string,
  teamId: string,
  materials: MaterialsCatalog,
  logistics: LogisticsCatalog,
  machines: MachineProfile[]
): Promise<void> {
  const services = getAppwriteServices();
  if (!services) return;

  const { databases } = services;
  const dbId = APPWRITE_CONFIG.databaseId;
  const colId = APPWRITE_CONFIG.collections.catalogItems;
  const perms = teamPermissions(teamId);

  const desiredItems: Array<{ category: CatalogCategory; itemId: string; payload: unknown }> = [
    ...materials.vinil.map((m) => ({ category: 'vinil' as const, itemId: m.id, payload: m })),
    ...(materials.chapas ?? []).map((m) => ({ category: 'chapas' as const, itemId: m.id, payload: m })),
    ...materials.laminacao.map((m) => ({ category: 'laminacao' as const, itemId: m.id, payload: m })),
    ...materials.tinta.map((m) => ({ category: 'tinta' as const, itemId: m.id, payload: m })),
    ...(materials.acabamentos ?? []).map((m) => ({ category: 'acabamentos' as const, itemId: m.id, payload: m })),
    ...materials.extras.map((m) => ({ category: 'extras' as const, itemId: m.id, payload: m })),
    ...logistics.shipping.map((m) => ({ category: 'shipping' as const, itemId: m.id, payload: m })),
    ...logistics.packaging.map((m) => ({ category: 'packaging' as const, itemId: m.id, payload: m })),
    ...machines.map((m) => ({ category: 'machine' as const, itemId: m.id, payload: m })),
  ];

  const desiredKeys = new Set(desiredItems.map((i) => `${workspaceId}:${i.category}:${i.itemId}`));

  // Delete removed catalog docs belonging to this workspace
  for (const [key, docId] of Array.from(catalogDocIds.entries())) {
    if (key.startsWith(`${workspaceId}:`) && !desiredKeys.has(key)) {
      try {
        await databases.deleteDocument({ databaseId: dbId, collectionId: colId, documentId: docId });
      } catch {
        // ignore missing doc
      }
      catalogDocIds.delete(key);
      catalogPayloadHashes.delete(key);
    }
  }

  for (const item of desiredItems) {
    const key = `${workspaceId}:${item.category}:${item.itemId}`;
    const existingDocId = catalogDocIds.get(key);
    const payloadJson = JSON.stringify(item.payload);

    // Skip unchanged documents to eliminate redundant N+1 HTTP updates
    if (existingDocId && catalogPayloadHashes.get(key) === payloadJson) {
      continue;
    }

    if (existingDocId) {
      try {
        await databases.updateDocument({
          databaseId: dbId,
          collectionId: colId,
          documentId: existingDocId,
          data: { payloadJson },
        });
        catalogPayloadHashes.set(key, payloadJson);
        continue;
      } catch (err) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? Number((err as { code?: unknown }).code)
            : 0;
        const type =
          typeof err === 'object' && err !== null && 'type' in err
            ? String((err as { type?: unknown }).type)
            : '';
        if (code !== 404 && type !== 'document_not_found') {
          throw err;
        }
        // Self-heal if another teammate deleted the cached document
        catalogDocIds.delete(key);
        catalogPayloadHashes.delete(key);
      }
    }
    {
      const created = await databases.createDocument<CatalogDoc>({
        databaseId: dbId,
        collectionId: colId,
        documentId: ID.unique(),
        data: {
          workspaceId,
          itemId: item.itemId,
          category: item.category,
          payloadJson,
        },
        permissions: perms,
      });
      catalogDocIds.set(key, created.$id);
      catalogPayloadHashes.set(key, payloadJson);
    }
  }
}

export function syncCatalogToCloud(
  workspaceId: string,
  teamId: string,
  materials: MaterialsCatalog,
  logistics: LogisticsCatalog,
  machines: MachineProfile[]
): Promise<void> {
  const prev = catalogSyncChains.get(workspaceId) ?? Promise.resolve();
  const next = prev
    .catch(() => undefined)
    .then(() => runSerializedCatalogSync(workspaceId, teamId, materials, logistics, machines));
  catalogSyncChains.set(workspaceId, next);
  return next;
}

export async function upsertClientInCloud(
  workspaceId: string,
  teamId: string,
  client: ClientRecord
): Promise<void> {
  const services = getAppwriteServices();
  if (!services) return;
  const { databases } = services;
  const dbId = APPWRITE_CONFIG.databaseId;
  const colId = APPWRITE_CONFIG.collections.clients;
  const key = `${workspaceId}:${client.id}`;
  const docId = clientDocIds.get(key);

  const data = {
    workspaceId,
    clientId: client.id,
    name: client.name,
    company: client.company,
    tier: client.tier,
    payloadJson: JSON.stringify(client),
  };

  if (docId) {
    await databases.updateDocument({ databaseId: dbId, collectionId: colId, documentId: docId, data });
  } else {
    const created = await databases.createDocument<ClientDoc>({
      databaseId: dbId,
      collectionId: colId,
      documentId: ID.unique(),
      data,
      permissions: teamPermissions(teamId),
    });
    clientDocIds.set(key, created.$id);
  }
}

export async function deleteClientInCloud(workspaceId: string, clientId: string): Promise<void> {
  const services = getAppwriteServices();
  if (!services) return;
  const key = `${workspaceId}:${clientId}`;
  let docId = clientDocIds.get(key);
  if (!docId) {
    const found = await services.databases.listDocuments<ClientDoc>({
      databaseId: APPWRITE_CONFIG.databaseId,
      collectionId: APPWRITE_CONFIG.collections.clients,
      queries: [
        Query.equal('workspaceId', workspaceId),
        Query.equal('clientId', clientId),
        Query.limit(1),
      ],
    });
    docId = found.documents[0]?.$id;
  }
  if (!docId) return;
  try {
    await services.databases.deleteDocument({
      databaseId: APPWRITE_CONFIG.databaseId,
      collectionId: APPWRITE_CONFIG.collections.clients,
      documentId: docId,
    });
  } finally {
    clientDocIds.delete(key);
  }
}

export async function upsertQuoteInCloud(
  workspaceId: string,
  teamId: string,
  quote: SavedQuote
): Promise<void> {
  const services = getAppwriteServices();
  if (!services) return;
  const { databases } = services;
  const dbId = APPWRITE_CONFIG.databaseId;
  const colId = APPWRITE_CONFIG.collections.quotes;
  const key = `${workspaceId}:${quote.id}`;
  const docId = quoteDocIds.get(key);

  const data = {
    workspaceId,
    quoteId: quote.id,
    quoteNumber: quote.quoteNumber,
    status: quote.status,
    createdAt: quote.createdAt,
    updatedAt: quote.updatedAt,
    payloadJson: JSON.stringify(quote),
  };

  if (docId) {
    await databases.updateDocument({ databaseId: dbId, collectionId: colId, documentId: docId, data });
  } else {
    const created = await databases.createDocument<QuoteDoc>({
      databaseId: dbId,
      collectionId: colId,
      documentId: ID.unique(),
      data,
      permissions: teamPermissions(teamId),
    });
    quoteDocIds.set(key, created.$id);
  }
}

export async function deleteQuoteInCloud(workspaceId: string, quoteId: string): Promise<void> {
  const services = getAppwriteServices();
  if (!services) return;
  const key = `${workspaceId}:${quoteId}`;
  let docId = quoteDocIds.get(key);
  if (!docId) {
    const found = await services.databases.listDocuments<QuoteDoc>({
      databaseId: APPWRITE_CONFIG.databaseId,
      collectionId: APPWRITE_CONFIG.collections.quotes,
      queries: [
        Query.equal('workspaceId', workspaceId),
        Query.equal('quoteId', quoteId),
        Query.limit(1),
      ],
    });
    docId = found.documents[0]?.$id;
  }
  if (!docId) return;
  try {
    await services.databases.deleteDocument({
      databaseId: APPWRITE_CONFIG.databaseId,
      collectionId: APPWRITE_CONFIG.collections.quotes,
      documentId: docId,
    });
  } finally {
    quoteDocIds.delete(key);
  }
}

export async function clearAllQuotesInCloud(workspaceId: string): Promise<void> {
  const services = getAppwriteServices();
  if (!services) return;
  const dbId = APPWRITE_CONFIG.databaseId;
  const colId = APPWRITE_CONFIG.collections.quotes;
  const remoteQuotes = await listAllDocuments<QuoteDoc>(services.databases, dbId, colId, [
    Query.equal('workspaceId', workspaceId),
  ]);
  for (const doc of remoteQuotes) {
    try {
      await services.databases.deleteDocument({
        databaseId: dbId,
        collectionId: colId,
        documentId: doc.$id,
      });
    } catch {
      // ignore missing doc
    }
  }
  for (const key of Array.from(quoteDocIds.keys())) {
    if (key.startsWith(`${workspaceId}:`)) {
      quoteDocIds.delete(key);
    }
  }
}

export async function deleteLogoFromAppwriteStorage(fileId: string): Promise<void> {
  const cleanId = fileId.trim();
  if (!cleanId) return;
  const services = getAppwriteServices();
  if (!services) return;
  try {
    await services.storage.deleteFile({
      bucketId: APPWRITE_CONFIG.buckets.companyLogos,
      fileId: cleanId,
    });
  } catch {
    // Best-effort cleanup of replaced/removed logo files
  }
}

export async function uploadLogoToAppwriteStorage(
  file: File,
  teamId: string
): Promise<{ fileId: string; viewUrl: string } | null> {
  const services = getAppwriteServices();
  if (!services) return null;
  try {
    const created = await services.storage.createFile({
      bucketId: APPWRITE_CONFIG.buckets.companyLogos,
      fileId: ID.unique(),
      file,
      permissions: [
        Permission.read(Role.any()),
        Permission.update(Role.team(teamId, 'owner')),
        Permission.update(Role.team(teamId, 'admin')),
        Permission.delete(Role.team(teamId, 'owner')),
        Permission.delete(Role.team(teamId, 'admin')),
      ],
    });
    const viewUrl = services.storage.getFileView({
      bucketId: APPWRITE_CONFIG.buckets.companyLogos,
      fileId: created.$id,
    });
    return { fileId: created.$id, viewUrl };
  } catch {
    return null;
  }
}

export async function listTeamMembers(teamId: string): Promise<TeamMember[]> {
  const services = getAppwriteServices();
  if (!services) return [];
  const res = await services.teams.listMemberships({ teamId });
  return res.memberships.map((m) => ({
    id: m.$id,
    userId: m.userId,
    name: m.userName || m.userEmail,
    email: m.userEmail,
    roles: m.roles,
    confirmed: m.confirm,
  }));
}

export async function inviteTeamMember(
  teamId: string,
  email: string,
  role: 'admin' | 'member',
  redirectUrl: string
): Promise<void> {
  const services = getAppwriteServices();
  if (!services) {
    throw new Error('Appwrite is not configured.');
  }
  await services.teams.createMembership({
    teamId,
    roles: [role],
    email: email.trim(),
    url: redirectUrl,
  });
}

export async function acceptTeamInvitation(
  teamId: string,
  membershipId: string,
  userId: string,
  secret: string
): Promise<void> {
  const services = getAppwriteServices();
  if (!services) {
    throw new Error('Appwrite is not configured.');
  }
  await services.teams.updateMembershipStatus({
    teamId: teamId.trim(),
    membershipId: membershipId.trim(),
    userId: userId.trim(),
    secret: secret.trim(),
  });
}

export async function migrateLocalDataToCloud(
  workspaceId: string,
  teamId: string,
  localData: {
    companyProfile: CompanyProfile;
    businessSettings: BusinessSettings;
    preferences: UserPreferences;
    materials: MaterialsCatalog;
    logistics: LogisticsCatalog;
    machines: MachineProfile[];
    clients: ClientRecord[];
    quotes: SavedQuote[];
  }
): Promise<void> {
  await saveWorkspaceProfileAndSettings(workspaceId, {
    companyProfile: localData.companyProfile,
    businessSettings: localData.businessSettings,
    preferences: localData.preferences,
  });
  await syncCatalogToCloud(
    workspaceId,
    teamId,
    localData.materials,
    localData.logistics,
    localData.machines
  );
  for (const client of localData.clients) {
    await upsertClientInCloud(workspaceId, teamId, client);
  }
  for (const quote of localData.quotes) {
    await upsertQuoteInCloud(workspaceId, teamId, quote);
  }
}
