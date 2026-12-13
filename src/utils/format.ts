export function formatPKR(amount: number, prefix = 'Rs.'): string {
  const rounded = Math.round(amount || 0);
  const absFormatted = Math.abs(rounded).toLocaleString('en-US');
  return rounded < 0 ? `-${prefix} ${absFormatted}` : `${prefix} ${absFormatted}`;
}

export function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  return dateStr.slice(0, 10);
}

export function formatDateTime(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return dateStr.slice(0, 16);
  return d.toLocaleString('en-PK', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}
