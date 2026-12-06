import {describe, expect, it} from 'vitest';
import {allocate, formatMoney, minorDigits, parseAmount, parseCents, parsePercentBps, splitEvenly} from './money';
import {formatRate, parseRate, toBase} from './currency';
import {cleanHandle, paypalLink, revolutLink} from './payLinks';

describe('parseAmount', () => {
	it.each([
		['12', 1200],
		['12.5', 1250],
		['12,50', 1250],
		['€ 0.01', 1],
		['0.10', 10],
		['1.234,56', 123456],
		['1,234.56', 123456],
		['1 234,56', 123456],
		['1.234', 123400],
		['12.345', 1234500], // three digits after a separator = thousands, as in hr-HR
	])('parses %s', (input, cents) => expect(parseCents(input)).toBe(cents));

	it.each(['', 'abc', '12.3456', '-5', '0', '1e3', '12..5'])('rejects %s', (input) => expect(parseCents(input)).toBeNull());

	it('respects currency decimals', () => {
		expect(minorDigits('JPY')).toBe(0);
		expect(parseAmount('1500', 0)).toBe(1500);
		expect(parseAmount('15.5', 0)).toBeNull();
		expect(minorDigits('EUR')).toBe(2);
	});

	it('avoids float drift (0.1 + 0.2)', () => {
		expect(parseCents('0.1')! + parseCents('0.2')!).toBe(parseCents('0.3'));
	});

	it('parses percentages into basis points', () => {
		expect(parsePercentBps('33.33')).toBe(3333);
		expect(parsePercentBps('100')).toBe(10000);
		expect(parsePercentBps('100.01')).toBeNull();
	});
});

describe('allocate (largest remainder)', () => {
	it('splits evenly with leftovers to the first people', () => {
		expect(splitEvenly(1000, 3)).toEqual([334, 333, 333]);
		expect(splitEvenly(1, 3)).toEqual([1, 0, 0]);
	});

	it('splits by weight, leftovers to the largest remainders', () => {
		expect(allocate(1000, [2, 1])).toEqual([667, 333]);
		expect(allocate(1000, [3333, 3333, 3334])).toEqual([333, 333, 334]);
	});

	it('always sums to the exact total, even for huge weights', () => {
		const weightSets = [[1], [1, 1], [1, 2, 3], [7, 0, 5], [3333, 3333, 3334], [123456789, 987654321]];
		for (let total = 0; total < 2000; total += 37) {
			for (const w of weightSets) expect(allocate(total, w).reduce((a, b) => a + b, 0)).toBe(total);
		}
		expect(allocate(9_000_000_000_000, [1, 1, 1]).reduce((a, b) => a + b, 0)).toBe(9_000_000_000_000);
	});

	it('rejects invalid input', () => {
		expect(() => allocate(10.5, [1, 1])).toThrow();
		expect(() => allocate(100, [])).toThrow();
		expect(() => allocate(100, [0, 0])).toThrow();
	});
});

describe('currency conversion', () => {
	it('parses rates into scaled integers', () => {
		expect(parseRate('400')).toBe(400_000_000);
		expect(parseRate('0,85')).toBe(850_000);
		expect(parseRate('0')).toBeNull();
		expect(parseRate('abc')).toBeNull();
		expect(formatRate(400_250_000)).toBe('400.25');
	});

	it('converts with integer maths and rounds half up', () => {
		// HUF uses whole forints. 1 EUR = 400 HUF: 10 000 HUF -> 25.00 EUR
		expect(minorDigits('HUF')).toBe(0);
		expect(toBase(10_000, 'HUF', 'EUR', 400_000_000)).toBe(2500);
		// 1 EUR = 160 JPY (0 decimals): 1000 JPY -> 6.25 EUR
		expect(toBase(1000, 'JPY', 'EUR', 160_000_000)).toBe(625);
		// 1 EUR = 3 XXX: 1.00 -> 0.333.. -> 0.33 ; 2.00 -> 0.666.. -> 0.67
		expect(toBase(100, 'USD', 'EUR', 3_000_000)).toBe(33);
		expect(toBase(200, 'USD', 'EUR', 3_000_000)).toBe(67);
		expect(toBase(500, 'EUR', 'EUR', undefined)).toBe(500);
		expect(() => toBase(500, 'USD', 'EUR', undefined)).toThrow();
	});

	it('formats money per locale', () => {
		expect(formatMoney(123456, 'EUR', 'en-IE')).toBe('€1,234.56');
		expect(formatMoney(123456, 'EUR', 'hr-HR').replace(/\s/g, ' ')).toBe('1.234,56 €');
	});
});

describe('payment links', () => {
	it('builds a PayPal.me link with amount and currency', () => {
		expect(paypalLink('ana.k', 16962, 'EUR')).toBe('https://paypal.me/ana.k/169.62EUR');
		expect(paypalLink('ana', 1500, 'JPY')).toBe('https://paypal.me/ana/1500JPY');
	});

	it('builds a Revolut.me link and strips unsafe characters', () => {
		expect(revolutLink('@marko')).toBe('https://revolut.me/marko');
		expect(cleanHandle('https://revolut.me/luka')).toBe('luka');
		expect(cleanHandle('a/../b?x=<script>')).toBe('a..bxscript');
	});
});
