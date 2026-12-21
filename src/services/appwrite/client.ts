import { Account, Client, Databases, Storage, Teams } from 'appwrite';
import { APPWRITE_CONFIG, isAppwriteConfigured } from './config';

export interface AppwriteServices {
  client: Client;
  account: Account;
  databases: Databases;
  teams: Teams;
  storage: Storage;
}

let cachedServices: AppwriteServices | null = null;

export function getAppwriteServices(): AppwriteServices | null {
  if (!isAppwriteConfigured()) return null;
  if (cachedServices) return cachedServices;

  const client = new Client()
    .setEndpoint(APPWRITE_CONFIG.endpoint)
    .setProject(APPWRITE_CONFIG.projectId);

  cachedServices = {
    client,
    account: new Account(client),
    databases: new Databases(client),
    teams: new Teams(client),
    storage: new Storage(client),
  };

  return cachedServices;
}

export async function createAppwriteJwt(): Promise<string | null> {
  const services = getAppwriteServices();
  if (!services) return null;
  try {
    const res = await services.account.createJWT();
    return res?.jwt || null;
  } catch {
    return null;
  }
}
