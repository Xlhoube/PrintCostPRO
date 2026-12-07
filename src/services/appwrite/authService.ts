import { ID, type Models } from 'appwrite';
import type { AuthUser } from '@/types';
import { getAppwriteServices } from './client';

function mapUser(u: Models.User<Models.Preferences>): AuthUser {
  return {
    id: u.$id,
    name: u.name || u.email,
    email: u.email,
    emailVerification: u.emailVerification,
  };
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const services = getAppwriteServices();
  if (!services) return null;
  try {
    const user = await services.account.get();
    return mapUser(user);
  } catch {
    return null;
  }
}

export async function registerWithEmail(
  name: string,
  email: string,
  password: string
): Promise<AuthUser> {
  const services = getAppwriteServices();
  if (!services) {
    throw new Error('Appwrite is not configured.');
  }

  await services.account.create({
    userId: ID.unique(),
    email: email.trim(),
    password,
    name: name.trim(),
  });

  await services.account.createEmailPasswordSession({
    email: email.trim(),
    password,
  });

  const user = await services.account.get();
  return mapUser(user);
}

export async function loginWithEmail(email: string, password: string): Promise<AuthUser> {
  const services = getAppwriteServices();
  if (!services) {
    throw new Error('Appwrite is not configured.');
  }

  await services.account.createEmailPasswordSession({
    email: email.trim(),
    password,
  });

  const user = await services.account.get();
  return mapUser(user);
}

export async function logout(): Promise<void> {
  const services = getAppwriteServices();
  if (!services) return;
  try {
    await services.account.deleteSession({ sessionId: 'current' });
  } catch {
    // Ignore if session already expired
  }
}

export async function requestPasswordRecovery(email: string, redirectUrl: string): Promise<void> {
  const services = getAppwriteServices();
  if (!services) {
    throw new Error('Appwrite is not configured.');
  }

  await services.account.createRecovery({
    email: email.trim(),
    url: redirectUrl,
  });
}

export async function completePasswordRecovery(
  userId: string,
  secret: string,
  password: string
): Promise<void> {
  const services = getAppwriteServices();
  if (!services) {
    throw new Error('Appwrite is not configured.');
  }

  await services.account.updateRecovery({
    userId: userId.trim(),
    secret: secret.trim(),
    password,
  });
}
