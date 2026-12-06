/**
 * Money is always handled as integer cents. Floats never touch a balance,
 * so 0.1 + 0.2 bugs can't happen and every split sums back to the exact total.
 */
export type Cents = number;

/** Parses user input like "12", "12.5", "12,50", "€12.50" into cents. Returns null if invalid. */
export function parseCents(input: string): Cents | null {
	const cleaned = input.trim().replace(/[€\s]/g, '').replace(',', '.');
	if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
	const [whole, frac = ''] = cleaned.split('.');
	const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
	return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

const formatter = new Intl.NumberFormat('en-IE', {style: 'currency', currency: 'EUR'});

export function formatCents(cents: Cents): string {
	return formatter.format(cents / 100);
}

/**
 * Splits `total` cents across `n` people so the parts sum exactly to `total`.
 * The leftover cents (total % n) go one each to the first people, so the
 * result is deterministic: 1000 / 3 -> [334, 333, 333].
 */
export function splitEvenly(total: Cents, n: number): Cents[] {
	if (!Number.isInteger(total) || total < 0) throw new Error('total must be a non-negative integer of cents');
	if (!Number.isInteger(n) || n <= 0) throw new Error('n must be a positive integer');
	const base = Math.floor(total / n);
	const remainder = total - base * n;
	return Array.from({length: n}, (_, i) => base + (i < remainder ? 1 : 0));
}
