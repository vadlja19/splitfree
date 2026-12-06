import {parseAmount, type Cents} from './money';

export type ReceiptGuess = {total: Cents | null; currency: string | null; merchant: string | null};

// "Total" in the languages most receipts around here use. Matched case-insensitively.
const TOTAL_WORDS = [
	'grand total', 'total due', 'amount due', 'balance due', 'total', 'ukupno', 'za platiti', 'za plaćanje',
	'za placanje', 'iznos', 'summe', 'gesamt', 'zu zahlen', 'totale', 'importe', 'összesen', 'suma', 'celkem',
	'razem', 'skupaj', 'montant', 'te betalen',
];
// Lines that look like totals but aren't the final amount.
const NOT_TOTAL = ['subtotal', 'sub total', 'sub-total', 'međuzbroj', 'medjuzbroj', 'zwischensumme', 'pdv', 'vat', 'tax', 'mwst', 'iva', 'osnovica', 'netto', 'net', 'tip', 'napojnica', 'change', 'povrat', 'cash', 'gotovina', 'kartica', 'card'];

const AMOUNT = /(?<![\d.,])(\d{1,3}(?:[.,\s]\d{3})+|\d+)[.,]\s?(\d{2})(?!\d)/g;

const CURRENCY_HINTS: [RegExp, string][] = [
	[/€|\beur\b/i, 'EUR'],
	[/\$|\busd\b/i, 'USD'],
	[/£|\bgbp\b/i, 'GBP'],
	[/\bchf\b/i, 'CHF'],
	[/\bft\b|\bhuf\b/i, 'HUF'],
	[/\bkč\b|\bczk\b/i, 'CZK'],
	[/\bzł\b|\bpln\b/i, 'PLN'],
	[/\bkm\b|\bbam\b/i, 'BAM'],
	[/\brsd\b|\bdin\b/i, 'RSD'],
];

// Each match is "<whole with optional thousands separators><decimal sep><2 digits>".
const amountsIn = (line: string): Cents[] =>
	[...line.matchAll(AMOUNT)]
		.map((m) => parseAmount(`${m[1].replace(/[.,\s]/g, '')}.${m[2]}`, 2))
		.filter((x): x is Cents => x !== null);

const has = (line: string, words: string[]) => {
	const l = line.toLowerCase();
	return words.some((w) => new RegExp(`(^|[^a-zčćšđžöüä])${w.replace(/[-\s]/g, '[-\\s]?')}([^a-zčćšđžöüä]|$)`).test(l));
};

/**
 * Guesses the total, currency and shop name from OCR text. Prefers the largest
 * amount on a "total" line (the total is never smaller than the subtotal) and
 * ignores subtotal/VAT/tip/change lines, falling back to the largest amount on
 * the receipt. VAT is already inside the total, so nothing is added.
 */
export function parseReceipt(text: string): ReceiptGuess {
	const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

	const candidates: Cents[] = [];
	lines.forEach((line, i) => {
		if (!has(line, TOTAL_WORDS) || has(line, NOT_TOTAL)) return;
		const here = amountsIn(line);
		const found = here.length ? here : amountsIn(lines[i + 1] ?? '');
		if (found.length) candidates.push(found[found.length - 1]);
	});
	const all = lines.flatMap(amountsIn);
	const total = candidates.length ? Math.max(...candidates) : all.length ? Math.max(...all) : null;

	let currency: string | null = null;
	for (const [re, code] of CURRENCY_HINTS) {
		if (re.test(text)) {
			currency = code;
			break;
		}
	}

	const merchant =
		lines.find((l) => {
			const letters = (l.match(/\p{L}/gu) ?? []).length;
			return letters >= 3 && letters / l.length > 0.6 && !has(l, TOTAL_WORDS) && !/račun|receipt|invoice|oib|vat no/i.test(l);
		}) ?? null;

	return {total, currency, merchant: merchant ? merchant.replace(/\s{2,}/g, ' ').slice(0, 40) : null};
}
