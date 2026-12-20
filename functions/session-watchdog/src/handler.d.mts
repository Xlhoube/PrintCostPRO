export const DEFAULT_MAX_SESSIONS: number;
export const DEFAULT_ALERT_EMAIL: string;

export interface SessionLike {
  $createdAt?: string;
  expire?: string;
  ip?: string;
  countryCode?: string;
  countryName?: string;
  osName?: string;
  osVersion?: string;
  clientName?: string;
  clientVersion?: string;
}

export interface UserLike {
  $id?: string;
  email?: string;
  name?: string;
}

export interface DeviceSummary {
  os: string;
  client: string;
  country: string;
  ip: string;
  createdAt: string;
}

export interface SessionAnalysis {
  userId: string;
  email: string;
  name: string;
  activeCount: number;
  maxSessions: number;
  distinctCountries: string[];
  distinctIps: string[];
  devices: DeviceSummary[];
  suspicious: boolean;
}

export function analyzeUserSessions(
  user: UserLike,
  sessions: SessionLike[],
  maxSessions?: number,
  now?: Date
): SessionAnalysis;

export function formatAlertEmail(params: {
  user: UserLike;
  analysis: SessionAnalysis;
  maxSessions?: number;
  alertTo?: string;
  now?: Date;
}): { to: string; subject: string; body: string };
