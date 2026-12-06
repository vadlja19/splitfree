import {minorDigits, type Cents} from './money';

/** Usernames may only contain these characters, so they can't inject anything into a URL. */
export const cleanHandle = (s: string) => s.trim().replace(/^@/, '').replace(/^https?:\/\/[^/]+\//, '').replace(/[^A-Za-z0-9._-]/g, '').slice(0, 40);

/** PayPal.me supports a pre-filled amount and currency: paypal.me/name/25.50EUR */
export function paypalLink(handle: string, minor: Cents, currency: string): string {
	const d = minorDigits(currency);
	const amount = (minor / 10 ** d).toFixed(d);
	return `https://paypal.me/${encodeURIComponent(cleanHandle(handle))}/${amount}${currency}`;
}

/** Revolut.me links open the person's page; the payer types the amount (Revolut doesn't pre-fill it). */
export function revolutLink(handle: string): string {
	return `https://revolut.me/${encodeURIComponent(cleanHandle(handle))}`;
}
