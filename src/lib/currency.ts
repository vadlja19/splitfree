import type {Cents} from './money';
import {minorDigits} from './money';

/** Currencies offered in the picker. Any ISO 4217 code works in links. */
export const CURRENCIES = [
	'EUR', 'USD', 'GBP', 'CHF', 'HUF', 'CZK', 'PLN', 'RON', 'BGN', 'RSD', 'BAM', 'MKD', 'ALL',
	'SEK', 'NOK', 'DKK', 'ISK', 'TRY', 'JPY', 'AUD', 'CAD', 'NZD', 'MXN', 'BRL', 'INR', 'CNY',
	'KRW', 'THB', 'AED', 'ZAR', 'EGP', 'MAD', 'SGD', 'HKD', 'ILS',
] as const;

export const isCurrencyCode = (c: unknown): c is string => typeof c === 'string' && /^[A-Z]{3}$/.test(c);

/** Rates are stored as integers: units of the foreign currency per 1 base unit, times 1,000,000. */
export const RATE_SCALE = 1_000_000;

/** Parses "400", "400.25" or "0,92" into a scaled integer rate. Returns null if invalid. */
export function parseRate(input: string): number | null {
	const s = input.trim().replace(',', '.');
	if (!/^\d+(\.\d{1,6})?$/.test(s)) return null;
	const [whole, frac = ''] = s.split('.');
	const scaled = Number(whole) * RATE_SCALE + Number(frac.padEnd(6, '0'));
	return scaled > 0 && Number.isSafeInteger(scaled) ? scaled : null;
}

export const formatRate = (scaled: number) => String(scaled / RATE_SCALE);

/**
 * Converts `minor` units of `from` into minor units of `base`, rounding half up.
 * `rate` = units of `from` per 1 `base`, scaled by RATE_SCALE (e.g. 1 EUR = 400 HUF -> 400_000_000).
 * Uses BigInt so amount x scale x rate can't overflow or lose precision.
 */
export function toBase(minor: Cents, from: string, base: string, rate: number | undefined): Cents {
	if (from === base) return minor;
	if (!rate || rate <= 0) throw new Error(`Missing exchange rate for ${from}`);
	const num = BigInt(minor) * 10n ** BigInt(minorDigits(base)) * BigInt(RATE_SCALE);
	const den = 10n ** BigInt(minorDigits(from)) * BigInt(rate);
	return Number((num * 2n + den) / (2n * den));
}

/**
 * Live rates from the European Central Bank via the free Frankfurter API (no key).
 * Returns scaled rates (units of each currency per 1 base). Optional: rates can
 * always be typed in by hand, so the app keeps working offline.
 */
export async function fetchRates(base: string, symbols: string[], signal?: AbortSignal): Promise<Record<string, number>> {
	const wanted = symbols.filter((s) => s !== base);
	if (wanted.length === 0) return {};
	const url = `https://api.frankfurter.dev/v1/latest?base=${base}&symbols=${wanted.join(',')}`;
	const res = await fetch(url, {signal});
	if (!res.ok) throw new Error(`Rates unavailable (${res.status})`);
	const data = (await res.json()) as {rates?: Record<string, number>};
	const out: Record<string, number> = {};
	for (const [code, value] of Object.entries(data.rates ?? {})) {
		if (isCurrencyCode(code) && typeof value === 'number' && value > 0) out[code] = Math.round(value * RATE_SCALE);
	}
	return out;
}
