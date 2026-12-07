import React from 'react';

interface CardProps {
  title: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export const Card: React.FC<CardProps> = ({ title, icon, children, action, className = '' }) => {
  return (
    <section
      className={`bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl card-shadow transition-shadow duration-200 card-hover overflow-hidden ${className}`}
    >
      <div className="flex justify-between items-center gap-3 px-5 py-3.5 border-b border-[var(--border-color)] bg-[var(--bg-tertiary)]/60">
        <h2 className="text-sm sm:text-base font-semibold text-[var(--text-primary)] m-0 flex items-center gap-2.5">
          {icon && <span className="text-[var(--accent-primary)] flex items-center">{icon}</span>}
          <span>{title}</span>
        </h2>
        {action && <div className="flex items-center gap-2">{action}</div>}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
};
