import {describe, expect, it} from 'vitest';
import {formatCents, parseCents, splitEvenly} from './money';
import {netBalances, rawDebts, settleUp, type Expense} from './settle';
import {decodeState, encodeState} from './urlState';
import {DEMO_EXPENSES, DEMO_PEOPLE} from './demo';

const exp = (amount: number, paidBy: number, splitAmong: number[]): Expense => ({
	id: 'x',
	description: 't',
	amount,
	paidBy,
	splitAmong,
});
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe('parseCents', () => {
	it.each([
		['12', 1200],
		['12.5', 1250],
		['12,50', 1250],
		['€ 0.01', 1],
		['0.10', 10],
	])('parses %s', (input, cents) => expect(parseCents(input)).toBe(cents));

	it.each(['', 'abc', '12.345', '-5', '0', '1e3', '12..5'])('rejects %s', (input) =>
		expect(parseCents(input)).toBeNull(),
	);

	it('avoids float drift (0.1 + 0.2)', () => {
		expect(parseCents('0.1')! + parseCents('0.2')!).toBe(parseCents('0.3'));
	});
});

describe('splitEvenly', () => {
	it('gives leftover cents to the first people, deterministically', () => {
		expect(splitEvenly(1000, 3)).toEqual([334, 333, 333]);
		expect(splitEvenly(1, 3)).toEqual([1, 0, 0]);
	});

	it('always sums to the exact total', () => {
		for (let total = 0; total < 500; total += 7) {
			for (let n = 1; n <= 9; n++) expect(sum(splitEvenly(total, n))).toBe(total);
		}
	});

	it('rejects invalid input', () => {
		expect(() => splitEvenly(10.5, 2)).toThrow();
		expect(() => splitEvenly(100, 0)).toThrow();
	});
});

describe('netBalances', () => {
	it('sums to zero even with indivisible amounts', () => {
		const balances = netBalances(3, [exp(1000, 0, [0, 1, 2]), exp(1, 1, [0, 1, 2]), exp(997, 2, [0, 1])]);
		expect(sum(balances)).toBe(0);
	});

	it('treats a self-paid solo expense as nothing owed', () => {
		expect(netBalances(2, [exp(500, 0, [0])])).toEqual([0, 0]);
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
			expect(t.amount).toBeGreaterThan(0);
			after[t.from] += t.amount;
			after[t.to] -= t.amount;
		}
		expect(after).toEqual([0, 0, 0, 0, 0]);
	});

	it('demo trip: 10 raw IOUs simplify to 3 payments', () => {
		const expenses = DEMO_EXPENSES.map((e, i) => ({...e, id: `e${i}`}));
		expect(rawDebts(expenses)).toHaveLength(10);
		const transfers = settleUp(netBalances(DEMO_PEOPLE.length, expenses));
		expect(transfers).toHaveLength(3);
	});
});

describe('URL state', () => {
	it('round-trips through the link', async () => {
		const state = {people: DEMO_PEOPLE, expenses: DEMO_EXPENSES.map((e, i) => ({...e, id: `e${i}`}))};
		const hash = await encodeState(state);
		expect(hash).toMatch(/^s=[A-Za-z0-9_-]+$/);
		expect(await decodeState('#' + hash)).toEqual(state);
	});

	it('ignores unrelated hashes and rejects tampered data', async () => {
		expect(await decodeState('#about')).toBeNull();
		const bad = await encodeState({people: ['A'], expenses: [exp(100, 5, [0])]});
		await expect(decodeState(bad)).rejects.toThrow();
	});
});

describe('formatCents', () => {
	it('formats euros', () => expect(formatCents(123456)).toBe('€1,234.56'));
});
