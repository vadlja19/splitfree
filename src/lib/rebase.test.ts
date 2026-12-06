import {describe, expect, it} from 'vitest';
import {rebaseState} from './rebase';
import {amountInBase, netBalances, settleUp} from './settle';
import {decodeState, encodeState, type AppState} from './urlState';
import {DEMO_EXPENSES, DEMO_PEOPLE} from './demo';

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const balancesOf = (s: AppState) => netBalances(s.people.length, s.expenses, s.payments, {base: s.base, rates: s.rates});

const demo = (): AppState => ({
	name: 'Trip',
	base: 'EUR',
	rates: {HUF: 400_000_000, USD: 1_080_000},
	people: DEMO_PEOPLE.map((name) => ({name})),
	expenses: [
		...DEMO_EXPENSES.map((e, i) => ({...e, id: `e${i}`})),
		{id: 'h', description: 'Lángos', amount: 6000, currency: 'HUF', paidBy: 0, splitAmong: [0, 1, 2, 3]},
		{id: 'u', description: 'Souvenir', amount: 2500, currency: 'USD', paidBy: 1, splitAmong: [1, 2], split: {kind: 'exact', values: [1000, 1500]}},
	],
	payments: [{id: 'p', from: 3, to: 0, amount: 10000}],
});

describe('changing the group currency', () => {
	const before = demo();
	const after = rebaseState(before, 'USD', 1_080_000); // 1 EUR = 1.08 USD

	it('keeps original amounts and currencies on every expense', () => {
		expect(after.base).toBe('USD');
		const apartment = after.expenses.find((e) => e.description === 'Apartment')!;
		expect(apartment).toMatchObject({amount: 32000, currency: 'EUR'});
		const souvenir = after.expenses.find((e) => e.id === 'u')!;
		expect(souvenir.amount).toBe(2500);
		expect(souvenir.currency).toBeUndefined(); // now the base currency
		expect(after.expenses.find((e) => e.id === 'h')).toMatchObject({amount: 6000, currency: 'HUF'});
	});

	it('re-expresses rates against the new base', () => {
		expect(after.rates.EUR).toBe(925_926); // 1 USD = 0.925926 EUR
		expect(after.rates.HUF).toBe(370_370_370); // 400 HUF per EUR / 1.08
		expect(after.rates.USD).toBeUndefined();
		expect(amountInBase({amount: 32000, currency: 'EUR'}, {base: after.base, rates: after.rates})).toBe(34560);
	});

	it('converts recorded payments once', () => {
		expect(after.payments[0].amount).toBe(10800); // €100.00 -> $108.00
	});

	it('balances still add up to exactly zero and match the old ones at the rate', () => {
		const b0 = balancesOf(before);
		const b1 = balancesOf(after);
		expect(sum(b1)).toBe(0);
		b0.forEach((v, i) => expect(Math.abs(b1[i] - Math.round(v * 1.08))).toBeLessThanOrEqual(4));
		expect(settleUp(b1).length).toBe(settleUp(b0).length);
	});

	it('survives the link round trip', async () => {
		expect(await decodeState(await encodeState(after))).toEqual({...after, payments: after.payments.map((p, i) => ({...p, id: `p${i}`})), expenses: after.expenses.map((e, i) => ({...e, id: `e${i}`}))});
	});

	it('switching back restores the original amounts', () => {
		const back = rebaseState(after, 'EUR', 925_926);
		expect(back.base).toBe('EUR');
		expect(back.expenses.find((e) => e.description === 'Apartment')!.currency).toBeUndefined();
		const b = balancesOf(back);
		expect(sum(b)).toBe(0);
		balancesOf(before).forEach((v, i) => expect(Math.abs(b[i] - v)).toBeLessThanOrEqual(4));
	});

	it('rejects a bad rate and ignores the same currency', () => {
		expect(() => rebaseState(before, 'USD', 0)).toThrow();
		expect(rebaseState(before, 'EUR', 1_000_000)).toBe(before);
	});
});
