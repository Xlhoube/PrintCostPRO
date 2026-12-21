import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_ALERT_EMAIL,
  DEFAULT_MAX_SESSIONS,
  analyzeUserSessions,
  formatAlertEmail,
} from '../../functions/session-watchdog/src/handler.mjs';
import { runSessionWatchdog } from '../../functions/public-quote-approval/src/watchdog.mjs';

describe('session-watchdog handler', () => {
  const now = new Date('2026-12-20T12:00:00.000Z');
  const user = {
    $id: 'usr_123',
    email: 'cliente@grafica.pt',
    name: 'Grafica Exemplo',
  };

  it('ignores expired sessions and does not flag accounts within the allowed limit', () => {
    const sessions = [
      { expire: '2027-01-01T00:00:00.000Z', ip: '1.1.1.1', countryName: 'Portugal', osName: 'Windows', clientName: 'Chrome' },
      { expire: '2027-01-01T00:00:00.000Z', ip: '1.1.1.2', countryName: 'Portugal', osName: 'Android', clientName: 'WebView' },
      { expire: '2027-01-01T00:00:00.000Z', ip: '1.1.1.3', countryName: 'Portugal', osName: 'macOS', clientName: 'Safari' },
      { expire: '2026-01-01T00:00:00.000Z', ip: '9.9.9.9', countryName: 'Brazil', osName: 'Linux', clientName: 'Firefox' },
    ];

    const analysis = analyzeUserSessions(user, sessions, DEFAULT_MAX_SESSIONS, now);
    expect(analysis.activeCount).toBe(3);
    expect(analysis.suspicious).toBe(false);
    expect(analysis.distinctCountries).toEqual(['Portugal']);
    expect(analysis.distinctIps).toHaveLength(3);
  });

  it('flags accounts exceeding the concurrent session limit and formats alert email cleanly', () => {
    const sessions = [
      { expire: '2027-01-01T00:00:00.000Z', ip: '1.1.1.1', countryName: 'Portugal', osName: 'Windows', osVersion: '11', clientName: 'Chrome' },
      { expire: '2027-01-01T00:00:00.000Z', ip: '1.1.1.2', countryName: 'Portugal', osName: 'Android', osVersion: '14', clientName: 'WebView' },
      { expire: '2027-01-01T00:00:00.000Z', ip: '2.2.2.2', countryName: 'Spain', osName: 'Windows', osVersion: '10', clientName: 'Edge' },
      { expire: '2027-01-01T00:00:00.000Z', ip: '3.3.3.3', countryName: 'France', osName: 'macOS', osVersion: '15', clientName: 'Safari' },
    ];

    const analysis = analyzeUserSessions(user, sessions, 3, now);
    expect(analysis.activeCount).toBe(4);
    expect(analysis.suspicious).toBe(true);
    expect(analysis.distinctCountries).toEqual(['Portugal', 'Spain', 'France']);
    expect(analysis.distinctIps).toHaveLength(4);

    const email = formatAlertEmail({ user, analysis, maxSessions: 3, now });
    expect(email.to).toBe(DEFAULT_ALERT_EMAIL);
    expect(email.subject).toContain('4 sessoes activas');
    expect(email.subject).toContain('cliente@grafica.pt');
    expect(email.body).toContain('Portugal, Spain, France');
    expect(email.body).toContain('Windows 11');
  });

  it('exercises embedded public-quote-approval watchdog.mjs with PII-free responses', async () => {
    const origFetch = globalThis.fetch;
    try {
      globalThis.fetch = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              users: [{ $id: 'u_emb', email: 'hidden@example.com', name: 'Hidden User' }],
            }),
            { status: 200 }
          )
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              sessions: [
                { expire: '2099-01-01T00:00:00Z', ip: '10.0.0.1' },
                { expire: '2099-01-01T00:00:00Z', ip: '10.0.0.2' },
                { expire: '2099-01-01T00:00:00Z', ip: '10.0.0.3' },
                { expire: '2099-01-01T00:00:00Z', ip: '10.0.0.4' },
              ],
            }),
            { status: 200 }
          )
        ) as unknown as typeof fetch;

      const out = await runSessionWatchdog({
        req: { headers: { 'x-appwrite-trigger': 'schedule' } },
        res: { json: (body: unknown) => body },
        ctx: { endpoint: 'https://appwrite.example.com/v1', projectId: 'proj', apiKey: 'key' },
        log: () => {},
        error: () => {},
      });

      expect(out).toEqual({
        ok: true,
        mode: 'session-watchdog',
        checkedUsers: 1,
        alertsTriggered: 1,
      });
      expect(JSON.stringify(out)).not.toContain('hidden@example.com');
      expect(JSON.stringify(out)).not.toContain('u_emb');
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
