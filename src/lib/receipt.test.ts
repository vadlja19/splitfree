import {describe, expect, it} from 'vitest';
import {parseReceipt} from './receipt';
import {COUNTRIES, countryByCode} from './countries';
import {STRINGS, translate} from './i18n';

describe('parseReceipt', () => {
	it('reads a Croatian receipt: picks UKUPNO, ignores PDV and subtotal', () => {
		const text = `KONOBA BURA
Riva 12, Hvar
OIB 12345678901
Račun br. 45/1/1
Pizza margherita     9,50
Pivo 0,5            2x 4,00   8,00
Međuzbroj           17,50
PDV 25%              3,50
UKUPNO EUR          17,50
Kartica             17,50`;
		expect(parseReceipt(text)).toEqual({total: 1750, currency: 'EUR', merchant: 'KONOBA BURA'});
	});

	it('reads an English receipt with tax added on top', () => {
		const text = `JOE'S DINER
Burger      12.99
Fries        4.50
Subtotal    17.49
Tax 8%       1.40
Tip          3.00
TOTAL     $ 21.89
Cash        25.00
Change       3.11`;
		const r = parseReceipt(text);
		expect(r.total).toBe(2189);
		expect(r.currency).toBe('USD');
		expect(r.merchant).toBe("JOE'S DINER");
	});

	it('handles a total on the next line and thousands separators', () => {
		const r = parseReceipt('HOTEL ADRIA\nAccommodation 3 nights\nTotal amount due\n1.234,56 €');
		expect(r.total).toBe(123456);
		expect(r.currency).toBe('EUR');
	});

	it('falls back to the largest amount when no total line is found', () => {
		expect(parseReceipt('Kava 2,00\nSok 3,50\n5,50').total).toBe(550);
	});

	it('returns nothing useful for empty text', () => {
		expect(parseReceipt('')).toEqual({total: null, currency: null, merchant: null});
	});
});

describe('countries and translations', () => {
	it('maps countries to language and currency', () => {
		expect(countryByCode('HR')).toMatchObject({lang: 'hr', currency: 'EUR', locale: 'hr-HR'});
		expect(countryByCode('HU')).toMatchObject({currency: 'HUF'});
		expect(new Set(COUNTRIES.map((c) => c.code)).size).toBe(COUNTRIES.length);
	});

	it('has every string in both languages with the same placeholders', () => {
		const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
		for (const key of Object.keys(STRINGS.en) as (keyof typeof STRINGS.en)[]) {
			expect(STRINGS.hr[key], key).toBeTruthy();
			expect(placeholders(STRINGS.hr[key]), key).toBe(placeholders(STRINGS.en[key]));
		}
		expect(translate('hr', 'byN', {n: 3})).toBe('na 3');
	});
});
