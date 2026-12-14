import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, X } from 'lucide-react';
import type { RepairStatus } from '../../shared/types';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}: ButtonProps) {
  const height = size === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-9 px-3.5 text-sm';
  const base =
    'kl-interactive inline-flex items-center justify-center gap-1.5 rounded-md font-medium focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap';

  const variants: Record<NonNullable<ButtonProps['variant']>, React.CSSProperties> = {
    primary: {
      backgroundColor: 'var(--accent)',
      color: 'var(--accent-contrast)',
      border: '1px solid transparent'
    },
    secondary: {
      backgroundColor: 'var(--bg-surface)',
      color: 'var(--text-primary)',
      border: '1px solid var(--border-strong)'
    },
    danger: {
      backgroundColor: 'var(--danger)',
      color: '#ffffff',
      border: '1px solid transparent'
    },
    ghost: {
      backgroundColor: 'transparent',
      color: 'var(--text-secondary)',
      border: '1px solid transparent'
    }
  };

  return (
    <button
      style={variants[variant]}
      className={`${base} ${height} hover:opacity-90 ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export function Input({ label, error, className = '', ...props }: InputProps) {
  return (
    <label className="block space-y-1">
      {label && (
        <span className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
          {label}
        </span>
      )}
      <input
        style={{
          backgroundColor: 'var(--bg-surface)',
          color: 'var(--text-primary)',
          borderColor: error ? 'var(--danger)' : 'var(--border-strong)'
        }}
        className={`h-9 w-full rounded-md border px-3 text-sm outline-none transition-colors focus:ring-1 ${className}`}
        {...props}
      />
      {error && (
        <span className="block text-xs" style={{ color: 'var(--danger)' }}>
          {error}
        </span>
      )}
    </label>
  );
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
}

export function Select({ label, className = '', children, ...props }: SelectProps) {
  return (
    <label className="block space-y-1">
      {label && (
        <span className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
          {label}
        </span>
      )}
      <select
        style={{
          backgroundColor: 'var(--bg-surface)',
          color: 'var(--text-primary)',
          borderColor: 'var(--border-strong)'
        }}
        className={`h-9 w-full rounded-md border px-2.5 text-sm outline-none transition-colors ${className}`}
        {...props}
      >
        {children}
      </select>
    </label>
  );
}

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
}

export function Textarea({ label, className = '', ...props }: TextareaProps) {
  return (
    <label className="block space-y-1">
      {label && (
        <span className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
          {label}
        </span>
      )}
      <textarea
        style={{
          backgroundColor: 'var(--bg-surface)',
          color: 'var(--text-primary)',
          borderColor: 'var(--border-strong)'
        }}
        className={`w-full rounded-md border px-3 py-2 text-sm outline-none transition-colors ${className}`}
        {...props}
      />
    </label>
  );
}

export function Card({
  children,
  className = '',
  elevated = false,
  interactive = false,
  onClick
}: {
  children: React.ReactNode;
  className?: string;
  elevated?: boolean;
  interactive?: boolean;
  onClick?: () => void;
}) {
  const isClickable = interactive || Boolean(onClick);
  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      style={{
        backgroundColor: elevated ? 'var(--bg-surface-elevated)' : 'var(--bg-surface)',
        borderColor: 'var(--border-color)',
        boxShadow: elevated ? 'var(--shadow-md)' : 'var(--shadow-sm)'
      }}
      className={`rounded-lg border ${isClickable ? 'kl-card-interactive cursor-pointer focus:outline-none focus-visible:ring-2' : ''} ${className}`}
    >
      {children}
    </div>
  );
}

export function AnimatedNumber({
  value,
  formatter
}: {
  value: number;
  formatter: (v: number) => string;
}) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const reduced =
      document.documentElement.getAttribute('data-reduced-motion') === 'true' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setDisplay(value);
      return;
    }

    const start = display;
    const diff = value - start;
    if (diff === 0) return;

    const duration = 220;
    const startTime = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(start + diff * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  return <>{formatter(display)}</>;
}

export function StatCard({
  label,
  value,
  subtext,
  tone = 'default',
  featured = false,
  interactive = false,
  onClick
}: {
  label: string;
  value: string;
  subtext?: string;
  tone?: 'default' | 'accent' | 'warning' | 'danger' | 'success';
  featured?: boolean;
  interactive?: boolean;
  onClick?: () => void;
}) {
  const toneColors: Record<string, string> = {
    default: 'var(--text-primary)',
    accent: 'var(--accent-text)',
    warning: 'var(--warning)',
    danger: 'var(--danger)',
    success: 'var(--success)'
  };

  return (
    <Card
      elevated={featured}
      interactive={interactive}
      onClick={onClick}
      className={`p-4 ${featured ? 'border-l-4' : ''}`}
    >
      <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
        {label}
      </div>
      <div
        className={`mt-1.5 font-semibold tracking-tight tabular-nums ${featured ? 'text-2xl' : 'text-xl'}`}
        style={{ color: toneColors[tone] }}
      >
        {value}
      </div>
      {subtext && (
        <div className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
          {subtext}
        </div>
      )}
    </Card>
  );
}

export function StatusPill({
  status,
  isCancelled
}: {
  status: RepairStatus;
  isCancelled?: boolean;
}) {
  if (isCancelled) {
    return (
      <span
        style={{
          backgroundColor: 'var(--danger-soft)',
          color: 'var(--danger)',
          borderColor: 'var(--danger)'
        }}
        className="inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap"
      >
        Cancelled
      </span>
    );
  }

  const styles: Record<RepairStatus, { bg: string; fg: string; bd: string }> = {
    Received: { bg: 'var(--bg-surface-muted)', fg: 'var(--text-secondary)', bd: 'var(--border-strong)' },
    Diagnosing: { bg: 'var(--accent-soft)', fg: 'var(--accent-text)', bd: 'var(--border-strong)' },
    'Waiting for Parts': { bg: 'var(--warning-soft)', fg: 'var(--warning)', bd: 'var(--warning)' },
    Repairing: { bg: 'var(--accent-soft)', fg: 'var(--accent-text)', bd: 'var(--accent)' },
    'Ready for Delivery': { bg: 'var(--success-soft)', fg: 'var(--success)', bd: 'var(--success)' },
    Delivered: { bg: 'var(--bg-surface-muted)', fg: 'var(--text-primary)', bd: 'var(--border-strong)' }
  };

  const s = styles[status];
  return (
    <span
      style={{ backgroundColor: s.bg, color: s.fg, borderColor: s.bd }}
      className="inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap"
    >
      {status}
    </span>
  );
}

export function SourceBadge({ source }: { source: 'purchased' | 'recovered' }) {
  const isPurchased = source === 'purchased';
  return (
    <span
      style={{
        backgroundColor: isPurchased ? 'var(--purchased-bg)' : 'var(--recovered-bg)',
        color: isPurchased ? 'var(--purchased-fg)' : 'var(--recovered-fg)'
      }}
      className="inline-flex items-center rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap"
    >
      {isPurchased ? 'PURCHASED' : 'RECOVERED'}
    </span>
  );
}

export function ConditionBadge({ condition }: { condition: 'Tested' | 'Untested' | 'Faulty' }) {
  const map = {
    Tested: { bg: 'var(--success-soft)', fg: 'var(--success)' },
    Untested: { bg: 'var(--warning-soft)', fg: 'var(--warning)' },
    Faulty: { bg: 'var(--danger-soft)', fg: 'var(--danger)' }
  };
  const c = map[condition];
  return (
    <span
      style={{ backgroundColor: c.bg, color: c.fg }}
      className="inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap"
    >
      {condition}
    </span>
  );
}

export function SortableHeader({
  label,
  active,
  direction,
  onClick,
  align = 'left'
}: {
  label: string;
  active: boolean;
  direction: 'asc' | 'desc';
  onClick: () => void;
  align?: 'left' | 'right';
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1 hover:opacity-80 ${align === 'right' ? 'ml-auto justify-end' : ''}`}
    >
      <span>{label}</span>
      {active ? (
        direction === 'asc' ? (
          <ArrowUp className="h-3 w-3" />
        ) : (
          <ArrowDown className="h-3 w-3" />
        )
      ) : (
        <ArrowUpDown className="h-3 w-3 opacity-40" />
      )}
    </button>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`kl-skeleton rounded ${className}`} />;
}

export function Modal({
  open,
  title,
  onClose,
  children,
  widthClass = 'max-w-2xl'
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  widthClass?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]">
      <div
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-color)',
          boxShadow: 'var(--shadow-md)'
        }}
        className={`kl-modal-enter flex max-h-[90vh] w-full ${widthClass} flex-col rounded-lg border`}
      >
        <div
          style={{ borderColor: 'var(--border-color)' }}
          className="flex items-center justify-between border-b px-5 py-3.5"
        >
          <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 transition-opacity hover:opacity-75"
            style={{ color: 'var(--text-muted)' }}
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  onConfirm,
  onCancel
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} title={title} onClose={onCancel} widthClass="max-w-md">
      <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
        {message}
      </p>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

export function EmptyState({
  title,
  description,
  action
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
        {title}
      </div>
      <div className="mt-1 max-w-md text-xs" style={{ color: 'var(--text-muted)' }}>
        {description}
      </div>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
