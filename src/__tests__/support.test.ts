import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildSupportMailtoUrl,
  buildSupportWhatsAppUrl,
  collectSafeDiagnostics,
  createSupportReference,
  deleteLocalSupportTicket,
  filterSupportTickets,
  formatSupportTicketText,
  loadLocalSupportTickets,
  submitSupportTicket,
} from '@/services/supportService';
import { APP_VERSION } from '@/data/changelog';

const storageBacking = new Map<string, string>();
const mockLocalStorage = {
  getItem: (key: string) => storageBacking.get(key) ?? null,
  setItem: (key: string, value: string) => {
    storageBacking.set(key, value);
  },
  removeItem: (key: string) => {
    storageBacking.delete(key);
  },
  clear: () => {
    storageBacking.clear();
  },
};

Object.defineProperty(globalThis, 'localStorage', {
  value: mockLocalStorage,
  writable: true,
});

describe('supportService', () => {
  beforeEach(() => {
    mockLocalStorage.clear();
  });

  it('creates valid support reference IDs and safe non-sensitive diagnostics', () => {
    const ref = createSupportReference(new Date('2026-12-08T12:00:00Z'));
    expect(ref).toMatch(/^SUP-2026-[A-Z0-9]{4}$/);

    const diag = collectSafeDiagnostics({
      plan: 'cloud',
      syncStatus: 'synced',
      lang: 'pt',
      currency: 'EUR',
      unit: 'cm',
    });

    expect(diag).toEqual({
      appVersion: `v${APP_VERSION}`,
      plan: 'cloud',
      syncStatus: 'synced',
      lang: 'pt',
      currency: 'EUR',
      unit: 'cm',
      viewport: expect.any(String),
      platform: expect.any(String),
    });
  });

  it('validates required fields and falls back cleanly to local storage when offline/no webhook', async () => {
    await expect(
      submitSupportTicket({
        category: 'bug',
        topic: '',
        priority: 'normal',
        rating: null,
        subject: '   ',
        message: 'Something broke',
        contactName: '',
        contactEmail: '',
        diagnostics: null,
      })
    ).rejects.toThrow('support_validation_required');

    const res = await submitSupportTicket(
      {
        category: 'suggestion',
        topic: 'Novo material ou acabamento automático',
        priority: 'normal',
        rating: 5,
        subject: 'Adicionar lona perfurada mesh',
        message: 'Seria útil ter um preset de lona microperfurada.',
        contactName: 'Joana',
        contactEmail: 'joana@grafica.pt',
        diagnostics: null,
      },
      {
        getServices: () => null,
        webhookUrl: '',
      }
    );

    expect(res.ticket.deliveryStatus).toBe('local_saved');
    expect(res.ticket.rating).toBe(5);
    expect(res.allTickets).toHaveLength(1);
    expect(loadLocalSupportTickets()).toHaveLength(1);
  });

  it('delivers via webhook when configured and gracefully falls back if webhook fails', async () => {
    const okFetch = vi.fn().mockResolvedValue({ ok: true });
    const sentRes = await submitSupportTicket(
      {
        category: 'calculation',
        topic: 'Nesting',
        priority: 'urgent',
        rating: null,
        subject: 'Dúvida rolo 1.60m',
        message: 'Como funciona a margem lateral?',
        contactName: 'Carlos',
        contactEmail: '',
        diagnostics: null,
      },
      {
        getServices: () => null,
        webhookUrl: 'https://hooks.example.com/support',
        fetchFn: okFetch as unknown as typeof fetch,
      }
    );

    expect(okFetch).toHaveBeenCalledTimes(1);
    expect(sentRes.ticket.deliveryStatus).toBe('webhook_sent');

    const failFetch = vi.fn().mockRejectedValue(new Error('Network offline'));
    const fallbackRes = await submitSupportTicket(
      {
        category: 'opinion',
        topic: 'Opinião geral',
        priority: 'normal',
        rating: 4,
        subject: 'Muito prático',
        message: 'Interface limpa.',
        contactName: '',
        contactEmail: '',
        diagnostics: null,
      },
      {
        getServices: () => null,
        webhookUrl: 'https://hooks.example.com/support',
        fetchFn: failFetch as unknown as typeof fetch,
      }
    );

    expect(fallbackRes.ticket.deliveryStatus).toBe('local_saved');
    expect(loadLocalSupportTickets()).toHaveLength(2);
  });

  it('filters tickets by category and search query, deletes entries, and formats Email/WhatsApp links', async () => {
    const { ticket: t1 } = await submitSupportTicket(
      {
        category: 'bug',
        topic: 'Mobile',
        priority: 'urgent',
        rating: null,
        subject: 'Menu cortado',
        message: 'Botão sobreposto no Android',
        contactName: 'Ana',
        contactEmail: 'ana@ex.pt',
        diagnostics: collectSafeDiagnostics({
          plan: 'lifetime',
          syncStatus: 'local',
          lang: 'pt',
          currency: 'EUR',
          unit: 'cm',
        }),
      },
      { getServices: () => null, webhookUrl: '' }
    );

    await submitSupportTicket(
      {
        category: 'opinion',
        topic: 'Elogio',
        priority: 'normal',
        rating: 5,
        subject: 'Excelente app',
        message: 'Poupa imenso tempo nos orçamentos.',
        contactName: 'Bruno',
        contactEmail: '',
        diagnostics: null,
      },
      { getServices: () => null, webhookUrl: '' }
    );

    const all = loadLocalSupportTickets();
    expect(filterSupportTickets(all, { category: 'all', query: '' })).toHaveLength(2);
    expect(filterSupportTickets(all, { category: 'bug', query: '' })).toHaveLength(1);
    expect(filterSupportTickets(all, { category: 'all', query: 'orçamentos' })).toHaveLength(1);
    expect(filterSupportTickets(all, { category: 'opinion', query: 'Android' })).toHaveLength(0);

    const text = formatSupportTicketText(t1, {
      categoryLabel: 'Erro / Bug Técnico',
      priorityLabel: 'Urgência: Urgente',
      ratingLabel: 'Avaliação',
      diagnosticsLabel: 'Diagnóstico',
    });
    expect(text).toContain(t1.reference);
    expect(text).toContain('Urgência: Urgente');
    expect(text).toContain(`Diagnóstico: v${APP_VERSION}`);

    const mailUrl = buildSupportMailtoUrl(t1, 'suporte@printcostpro.com', text);
    expect(mailUrl.startsWith('mailto:suporte@printcostpro.com?subject=')).toBe(true);

    const waUrl = buildSupportWhatsAppUrl('+351912345678', text);
    expect(waUrl.startsWith('https://wa.me/351912345678?text=')).toBe(true);

    const remaining = deleteLocalSupportTicket(t1.id);
    expect(remaining).toHaveLength(1);
  });
});
