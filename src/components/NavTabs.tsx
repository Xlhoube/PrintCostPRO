import React from 'react';
import { BarChart3, Calculator, History, Users } from 'lucide-react';
import type { AppTab } from '@/types';
import type { TranslatorFn } from '@/i18n';

interface NavTabsProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  quotesCount: number;
  clientsCount: number;
  t: TranslatorFn;
}

export const NavTabs: React.FC<NavTabsProps> = ({
  activeTab,
  onSelectTab,
  quotesCount,
  clientsCount,
  t,
}) => {
  const tabs: Array<{
    id: AppTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    { id: 'quote', label: t('nav_quote'), icon: <Calculator className="w-4 h-4" /> },
    { id: 'history', label: t('nav_history'), icon: <History className="w-4 h-4" />, badge: quotesCount },
    { id: 'clients', label: t('nav_clients'), icon: <Users className="w-4 h-4" />, badge: clientsCount },
    { id: 'analytics', label: t('nav_analytics'), icon: <BarChart3 className="w-4 h-4" /> },
  ];

  return (
    <nav
      aria-label="Primary"
      className="flex flex-wrap gap-1.5 p-1.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-color)] card-shadow mb-6"
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSelectTab(tab.id)}
            className={`flex-1 min-w-[130px] flex items-center justify-center gap-2 py-2.5 px-3.5 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
              isActive
                ? 'bg-[var(--accent-primary)] text-white shadow-sm'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.badge !== undefined && tab.badge > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : 'bg-[var(--bg-tertiary)] text-[var(--text-secondary)]'
                }`}
              >
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
};
