/**
 * Money is always handled as integer minor units (cents for EUR, whole forints
 * for HUF...). Floats never touch a balance, so 0.1 + 0.2 bugs can't happen and
 * every split sums back to the exact total.
 */
export type Cents = number;

/** Decimal places a currency uses (EUR 2, JPY 0, ...), from the platform's ISO 4217 data. */
export function minorDigits(currency: string): number {
	try {
		return new Intl.NumberFormat('en', {style: 'currency', currency}).resolvedOptions().maximumFractionDigits ?? 2;
	} catch {
		return 2;
	}
}

/**
 * Parses user input like "12", "12.5", "12,50", "€12.50", "1.234,56" or "1,234.56"
 * into minor units for a currency with `digits` decimals. Returns null if invalid.
 */
export function parseAmount(input: string, digits = 2, {allowZero = false} = {}): Cents | null {
	if (input.trim() === '') return allowZero ? 0 : null;
	const s = input.replace(/[€$£\s]/g, '');
	if (!/^[\d.,]+$/.test(s) || /[.,]{2}/.test(s)) return null;

	// The last separator is the decimal point when 0-2 digits follow it (or exactly
	// `digits` for 3-decimal currencies). Three digits after it means a thousands
	// separator ("1.234" = one thousand two hundred thirty-four). Every other
	// separator is a thousands separator, so both "1.234,56" and "1,234.56" work.
	const lastSep = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
	let whole = s;
	let frac = '';
	if (lastSep >= 0) {
		const tail = s.slice(lastSep + 1);
		const isDecimal = tail.length === 3 ? digits === 3 : tail.length <= 2;
		if (isDecimal) {
			whole = s.slice(0, lastSep);
			frac = tail;
		}
	}
	// Thousands separators must split the whole part into groups of exactly 3 digits.
	if (/[.,]/.test(whole) && !/^\d{1,3}([.,]\d{3})+$/.test(whole)) return null;
	whole = whole.replace(/[.,]/g, '') || '0';
	if (!/^\d+$/.test(whole) || frac.length > digits) return null;
	const value = Number(whole) * 10 ** digits + Number(frac.padEnd(digits, '0') || 0);
	if (!Number.isSafeInteger(value)) return null;
	if (value === 0 && !allowZero) return null;
	return value;
}

/** Backwards-compatible helpers for 2-decimal amounts. */
export const parseCents = (input: string) => parseAmount(input, 2);
export const parseCentsAllowZero = (input: string) => parseAmount(input, 2, {allowZero: true});

/** Parses a percentage like "33.33" into basis points (3333). Returns null if invalid. */
export function parsePercentBps(input: string): number | null {
	const cleaned = input.trim().replace('%', '').replace(',', '.');
	if (cleaned === '') return 0;
	if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
	const [whole, frac = ''] = cleaned.split('.');
	const bps = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
	return bps <= 10000 ? bps : null;
}

const formatters = new Map<string, Intl.NumberFormat>();

/** Formats minor units in a currency for a locale, e.g. 123456 EUR -> "€1,234.56" (en) / "1.234,56 €" (hr). */
export function formatMoney(minor: Cents, currency = 'EUR', locale = 'en-IE'): string {
	const key = `${locale}|${currency}`;
	let f = formatters.get(key);
	if (!f) {
		f = new Intl.NumberFormat(locale, {style: 'currency', currency});
		formatters.set(key, f);
	}
	return f.format(minor / 10 ** minorDigits(currency));
}

export const formatCents = (cents: Cents) => formatMoney(cents, 'EUR', 'en-IE');

/**
 * Splits `total` in proportion to `weights` so the parts sum exactly to `total`
 * (largest-remainder method). Each person gets the floor of their exact share;
 * the leftover units go to whoever had the biggest fractional remainder, ties
 * broken by position, so results are deterministic.
 *   allocate(1000, [1, 1, 1]) -> [334, 333, 333]
 *   allocate(1000, [2, 1])    -> [667, 333]
 */
export function allocate(total: Cents, weights: number[]): Cents[] {
	if (!Number.isInteger(total) || total < 0) throw new Error('total must be a non-negative integer');
	if (weights.length === 0) throw new Error('need at least one weight');
	if (!weights.every((w) => Number.isInteger(w) && w >= 0)) throw new Error('weights must be non-negative integers');
	const sum = weights.reduce((a, b) => a + b, 0);
	if (sum === 0) throw new Error('weights must not all be zero');

	// BigInt keeps total * weight exact even for large amounts and weights.
	const T = BigInt(total);
	const S = BigInt(sum);
	const parts = weights.map((w) => Number((T * BigInt(w)) / S));
	const remainders = weights.map((w, i) => ({i, r: (T * BigInt(w)) % S}));
	let leftover = total - parts.reduce((a, b) => a + b, 0);
	remainders.sort((a, b) => (a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1));
	for (let k = 0; leftover > 0; k++, leftover--) parts[remainders[k].i] += 1;
	return parts;
}

/** Even split: the first (total % n) people pay one extra unit. */
export function splitEvenly(total: Cents, n: number): Cents[] {
	if (!Number.isInteger(n) || n <= 0) throw new Error('n must be a positive integer');
	return allocate(total, new Array(n).fill(1));
}
