/**
 * Money is always handled as integer cents. Floats never touch a balance,
 * so 0.1 + 0.2 bugs can't happen and every split sums back to the exact total.
 */
export type Cents = number;

/** Parses user input like "12", "12.5", "12,50", "€12.50" into cents. Returns null if invalid or zero. */
export function parseCents(input: string): Cents | null {
	const cleaned = input.trim().replace(/[€\s]/g, '').replace(',', '.');
	if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
	const [whole, frac = ''] = cleaned.split('.');
	const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
	return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

/** Like parseCents but allows 0 (for per-person exact amounts). Empty input counts as 0. */
export function parseCentsAllowZero(input: string): Cents | null {
	if (input.trim() === '') return 0;
	if (/^\s*0+([.,]0{0,2})?\s*$/.test(input)) return 0;
	return parseCents(input);
}

/** Parses a percentage like "33.33" into basis points (3333). Returns null if invalid. */
export function parsePercentBps(input: string): number | null {
	const cleaned = input.trim().replace('%', '').replace(',', '.');
	if (cleaned === '') return 0;
	if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
	const [whole, frac = ''] = cleaned.split('.');
	const bps = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
	return bps <= 10000 ? bps : null;
}

const formatter = new Intl.NumberFormat('en-IE', {style: 'currency', currency: 'EUR'});

export function formatCents(cents: Cents): string {
	return formatter.format(cents / 100);
}

/**
 * Splits `total` cents in proportion to `weights` so the parts sum exactly to
 * `total` (largest-remainder method). Each person gets the floor of their exact
 * share; the leftover cents go to whoever had the biggest fractional remainder,
 * ties broken by position, so results are deterministic.
 *   allocate(1000, [1, 1, 1]) -> [334, 333, 333]
 *   allocate(1000, [2, 1])    -> [667, 333]
 */
export function allocate(total: Cents, weights: number[]): Cents[] {
	if (!Number.isInteger(total) || total < 0) throw new Error('total must be a non-negative integer of cents');
	if (weights.length === 0) throw new Error('need at least one weight');
	if (!weights.every((w) => Number.isInteger(w) && w >= 0)) throw new Error('weights must be non-negative integers');
	const sum = weights.reduce((a, b) => a + b, 0);
	if (sum === 0) throw new Error('weights must not all be zero');

	// Integer math only: total * w can't overflow for realistic amounts (< 2^53).
	const parts = weights.map((w) => Math.floor((total * w) / sum));
	const remainders = weights.map((w, i) => ({i, r: (total * w) % sum}));
	let leftover = total - parts.reduce((a, b) => a + b, 0);
	remainders.sort((a, b) => b.r - a.r || a.i - b.i);
	for (let k = 0; leftover > 0; k++, leftover--) parts[remainders[k].i] += 1;
	return parts;
}

/** Even split: the first (total % n) people pay one extra cent. */
export function splitEvenly(total: Cents, n: number): Cents[] {
	if (!Number.isInteger(n) || n <= 0) throw new Error('n must be a positive integer');
	return allocate(total, new Array(n).fill(1));
}
