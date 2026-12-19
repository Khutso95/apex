import type { OddsFormat } from './types';

export function formatOdds(decimal: number, format: OddsFormat) {
  if (!Number.isFinite(decimal) || decimal <= 1) return '—';
  if (format === 'decimal') return decimal.toFixed(2);
  const profit = decimal - 1;
  if (decimal >= 2) return `+${Math.round(profit * 100)}`;
  return `-${Math.round(100 / profit)}`;
}

export function kickoffLabel(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    weekday: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function timeLabel(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function oddsCents(odds: number) {
  return Math.round(odds * 100);
}
