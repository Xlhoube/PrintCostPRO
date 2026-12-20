import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ALERT_EMAIL,
  DEFAULT_MAX_SESSIONS,
  analyzeUserSessions,
  formatAlertEmail,
} from '../../functions/session-watchdog/src/handler.mjs';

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
});
