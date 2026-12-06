import {describe, expect, it} from 'vitest';
import {netBalances, rawDebts, settleUp, shares, validateSplit, type Expense, type Money} from './settle';
import {settleSummary} from './summary';
import {formatMoney} from './money';
import {DEMO_EXPENSES, DEMO_PEOPLE} from './demo';

const exp = (amount: number, paidBy: number, splitAmong: number[], split?: Expense['split'], currency?: string): Expense => ({
	id: 'x',
	description: 't',
	amount,
	paidBy,
	splitAmong,
	...(split ? {split} : {}),
	...(currency ? {currency} : {}),
});
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const demo = () => DEMO_EXPENSES.map((e, i) => ({...e, id: `e${i}`}));

describe('uneven splits', () => {
	it('shares: 2 shares vs 1 share', () => {
		expect(shares(exp(3000, 0, [0, 1], {kind: 'shares', values: [2, 1]}))).toEqual([2000, 1000]);
	});

	it('percent: must add up to 100%', () => {
		expect(shares(exp(5000, 0, [0, 1], {kind: 'percent', values: [7000, 3000]}))).toEqual([3500, 1500]);
		expect(validateSplit(5000, [0, 1], {kind: 'percent', values: [7000, 2000]})).toMatch(/90%/);
	});

	it('exact: must add up to the amount', () => {
		expect(shares(exp(1500, 0, [0, 1], {kind: 'exact', values: [1200, 300]}))).toEqual([1200, 300]);
		expect(validateSplit(1500, [0, 1], {kind: 'exact', values: [1200, 200]})).not.toBeNull();
	});

	it('rejects mismatched or negative values', () => {
		expect(validateSplit(100, [0, 1], {kind: 'shares', values: [1]})).not.toBeNull();
		expect(validateSplit(100, [0, 1], {kind: 'shares', values: [1, -1]})).not.toBeNull();
		expect(validateSplit(100, [0, 1], {kind: 'shares', values: [0, 0]})).not.toBeNull();
		expect(validateSplit(100, [], {kind: 'equal'})).not.toBeNull();
	});

	it('balances sum to zero with mixed split types', () => {
		const balances = netBalances(3, [
			exp(1001, 0, [0, 1, 2]),
			exp(999, 1, [0, 1, 2], {kind: 'shares', values: [1, 2, 4]}),
			exp(1234, 2, [0, 2], {kind: 'percent', values: [3333, 6667]}),
			exp(500, 0, [1, 2], {kind: 'exact', values: [123, 377]}),
		]);
		expect(sum(balances)).toBe(0);
	});
});

describe('multiple currencies', () => {
	const money: Money = {base: 'EUR', rates: {HUF: 400_000_000, USD: 1_080_000}};

	it('converts foreign expenses to the base currency before splitting', () => {
		// 12 000 HUF (whole forints) = 30.00 EUR, split by 2
		expect(shares(exp(12_000, 0, [0, 1], undefined, 'HUF'), money)).toEqual([1500, 1500]);
	});

	it('exact amounts in a foreign currency still add up after conversion', () => {
		const parts = shares(exp(1000, 0, [0, 1, 2], {kind: 'exact', values: [333, 333, 334]}, 'USD'), money);
		expect(sum(parts)).toBe(926); // 10.00 USD / 1.08 = 9.259.. -> 9.26 EUR
	});

	it('balances stay exact across currencies', () => {
		const b = netBalances(3, [exp(999_999, 0, [0, 1, 2], undefined, 'HUF'), exp(1234, 1, [1, 2], undefined, 'USD'), exp(777, 2, [0, 1, 2])], [], money);
		expect(sum(b)).toBe(0);
	});
});

describe('payments (mark as paid)', () => {
	it('paying a suggested transfer settles that debt', () => {
		const transfers = settleUp(netBalances(4, demo()));
		const after = settleUp(netBalances(4, demo(), [{id: 'p0', ...transfers[0]}]));
		expect(after).toEqual(transfers.slice(1));
	});

	it('paying everything leaves everyone even', () => {
		const payments = settleUp(netBalances(4, demo())).map((t, i) => ({id: `p${i}`, ...t}));
		expect(netBalances(4, demo(), payments)).toEqual([0, 0, 0, 0]);
	});
});

describe('after settling up', () => {
	// Ana (0), Marko (1), Luka (2). Ana pays €90 dinner for all three: Marko and Luka owe €30 each.
	const dinner = exp(9000, 0, [0, 1, 2]);
	const settled = [
		{id: 'p0', from: 1, to: 0, amount: 3000},
		{id: 'p1', from: 2, to: 0, amount: 3000},
	];

	it('an expense added after a full settlement only creates the new debt', () => {
		expect(netBalances(3, [dinner], settled)).toEqual([0, 0, 0]);
		// Next day Luka pays €20 for coffee shared with Marko.
		const coffee = exp(2000, 2, [1, 2]);
		const balances = netBalances(3, [dinner, coffee], settled);
		expect(balances).toEqual([0, -1000, 1000]);
		expect(settleUp(balances)).toEqual([{from: 1, to: 2, amount: 1000}]);
	});

	it('a partial payment reduces the debt without erasing it', () => {
		const balances = netBalances(3, [dinner], [{id: 'p0', from: 1, to: 0, amount: 1000}]);
		expect(balances).toEqual([5000, -2000, -3000]);
		expect(sum(balances)).toBe(0);
	});

	it('payments offset balances but leave the expense history untouched', () => {
		const expenses = [dinner];
		netBalances(3, expenses, settled);
		expect(expenses).toEqual([dinner]);
		// The raw IOUs still show who owed whom for the dinner.
		expect(rawDebts(expenses)).toEqual([
			{from: 1, to: 0, amount: 3000},
			{from: 2, to: 0, amount: 3000},
		]);
	});

	it('undoing a payment restores the previous balances', () => {
		const before = netBalances(3, [dinner]);
		const undone = settled.filter((p) => p.id !== 'p1');
		expect(netBalances(3, [dinner], undone)).toEqual([3000, 0, -3000]);
		expect(netBalances(3, [dinner], [])).toEqual(before);
	});

	it('overpaying flips the direction instead of losing money', () => {
		const balances = netBalances(3, [dinner], [{id: 'p0', from: 1, to: 0, amount: 4000}]);
		// Marko paid €40 on a €30 debt: Ana is owed €20 (by Luka), Marko is owed €10 back.
		expect(balances).toEqual([2000, 1000, -3000]);
		expect(settleUp(balances)).toEqual([
			{from: 2, to: 0, amount: 2000},
			{from: 2, to: 1, amount: 1000},
		]);
	});

	it('cent remainders never drift: €100 split three ways, then settled', () => {
		const e = exp(10000, 0, [0, 1, 2]);
		expect(shares(e)).toEqual([3334, 3333, 3333]);
		const payments = settleUp(netBalances(3, [e])).map((t, i) => ({id: `p${i}`, ...t}));
		expect(netBalances(3, [e], payments)).toEqual([0, 0, 0]);
	});
});

describe('settleUp', () => {
	it('returns no transfers when everyone is even', () => {
		expect(settleUp([0, 0, 0])).toEqual([]);
		expect(settleUp([])).toEqual([]);
	});

	it('settles in at most people - 1 transfers and zeroes every balance', () => {
		const balances = [5000, -1200, -3300, 2100, -2600];
		const transfers = settleUp(balances);
		expect(transfers.length).toBeLessThanOrEqual(balances.length - 1);
		const after = [...balances];
		for (const t of transfers) {
			after[t.from] += t.amount;
			after[t.to] -= t.amount;
		}
		expect(after).toEqual([0, 0, 0, 0, 0]);
	});

	it('demo trip: 10 raw IOUs simplify to 3 payments', () => {
		expect(rawDebts(demo())).toHaveLength(10);
		expect(settleUp(netBalances(DEMO_PEOPLE.length, demo()))).toHaveLength(3);
	});
});

describe('summary', () => {
	it('builds a chat-ready summary', () => {
		const text = settleSummary(['Ana', 'Ivana'], [{from: 1, to: 0, amount: 16962}], 'https://x.test/#s=abc', (m) => formatMoney(m, 'EUR', 'en-IE'));
		expect(text).toBe('💸 Settle up (SplitFree)\nIvana → Ana: €169.62\n\nDetails: https://x.test/#s=abc');
	});
});
