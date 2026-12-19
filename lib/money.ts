export const MIN_STAKE = 100;
export const MAX_STAKE = 100_000;
export const MAX_RETURN = 2_000_000;
export const MIN_DEPOSIT = 1_000;
export const MAX_DEPOSIT = 500_000;
export const MIN_WITHDRAW = 1_000;

export function money(cents: number, withSign = false) {
  const sign = cents < 0 ? '-' : withSign && cents > 0 ? '+' : '';
  const abs = Math.abs(cents);
  const [whole, fraction] = (abs / 100).toFixed(2).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}R${grouped}.${fraction}`;
}

export function sanitizeMoneyInput(value: string) {
  const cleaned = value.replace(/[^0-9.]/g, '');
  const parts = cleaned.split('.');
  const rands = parts[0].replace(/^0+(?=\d)/, '').slice(0, 6);
  if (parts.length === 1) return rands;
  return `${rands || '0'}.${parts.slice(1).join('').slice(0, 2)}`;
}

export function amountToCents(input: string) {
  const cleaned = input.trim();
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
  const [rands, fraction = ''] = cleaned.split('.');
  const cents = Number(rands) * 100 + Number(fraction.padEnd(2, '0').slice(0, 2));
  if (!Number.isSafeInteger(cents)) return null;
  return cents;
}
