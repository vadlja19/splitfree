import {describe, expect, it} from 'vitest';
import {allocate, formatCents, parseCents, parseCentsAllowZero, parsePercentBps, splitEvenly} from './money';
import {netBalances, rawDebts, settleUp, shares, validateSplit, type Expense} from './settle';
import {decodeState, encodeState, type AppState} from './urlState';
import {settleSummary} from './summary';
import {DEMO_EXPENSES, DEMO_PEOPLE} from './demo';

const exp = (amount: number, paidBy: number, splitAmong: number[], split?: Expense['split']): Expense => ({
	id: 'x',
	description: 't',
	amount,
	paidBy,
	splitAmong,
	...(split ? {split} : {}),
});
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const demoExpenses = () => DEMO_EXPENSES.map((e, i) => ({...e, id: `e${i}`}));

describe('parsing', () => {
	it.each([
		['12', 1200],
		['12.5', 1250],
		['12,50', 1250],
		['€ 0.01', 1],
		['0.10', 10],
	])('parseCents(%s)', (input, cents) => expect(parseCents(input)).toBe(cents));

	it.each(['', 'abc', '12.345', '-5', '0', '1e3', '12..5'])('parseCents rejects %s', (input) =>
		expect(parseCents(input)).toBeNull(),
	);

	it('avoids float drift (0.1 + 0.2)', () => {
		expect(parseCents('0.1')! + parseCents('0.2')!).toBe(parseCents('0.3'));
	});

	it('parses zero amounts and percentages', () => {
		expect(parseCentsAllowZero('')).toBe(0);
		expect(parseCentsAllowZero('0.00')).toBe(0);
		expect(parseCentsAllowZero('3,20')).toBe(320);
		expect(parsePercentBps('33.33')).toBe(3333);
		expect(parsePercentBps('100')).toBe(10000);
		expect(parsePercentBps('100.01')).toBeNull();
		expect(parsePercentBps('1.234')).toBeNull();
	});
});

describe('allocate (largest remainder)', () => {
	it('splits evenly with leftover cents to the first people', () => {
		expect(splitEvenly(1000, 3)).toEqual([334, 333, 333]);
		expect(splitEvenly(1, 3)).toEqual([1, 0, 0]);
	});

	it('splits by weight and gives leftovers to the largest remainders', () => {
		expect(allocate(1000, [2, 1])).toEqual([667, 333]);
		expect(allocate(100, [1, 1, 1, 0])).toEqual([34, 33, 33, 0]);
		// 33.33% / 33.33% / 33.34% of €10.00
		expect(allocate(1000, [3333, 3333, 3334])).toEqual([333, 333, 334]);
	});

	it('always sums to the exact total', () => {
		const weightSets = [[1], [1, 1], [1, 2, 3], [7, 0, 5], [3333, 3333, 3334], [1, 1, 1, 1, 1, 1, 1]];
		for (let total = 0; total < 2000; total += 37) {
			for (const w of weightSets) expect(sum(allocate(total, w))).toBe(total);
		}
	});

	it('rejects invalid input', () => {
		expect(() => allocate(10.5, [1, 1])).toThrow();
		expect(() => allocate(100, [])).toThrow();
		expect(() => allocate(100, [0, 0])).toThrow();
		expect(() => allocate(100, [1.5, 1])).toThrow();
	});
});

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

	it('balances still sum to zero with mixed split types', () => {
		const balances = netBalances(3, [
			exp(1001, 0, [0, 1, 2]),
			exp(999, 1, [0, 1, 2], {kind: 'shares', values: [1, 2, 4]}),
			exp(1234, 2, [0, 2], {kind: 'percent', values: [3333, 6667]}),
			exp(500, 0, [1, 2], {kind: 'exact', values: [123, 377]}),
		]);
		expect(sum(balances)).toBe(0);
	});
});

describe('payments (mark as paid)', () => {
	it('paying a suggested transfer settles that debt', () => {
		const expenses = demoExpenses();
		const transfers = settleUp(netBalances(4, expenses));
		const payments = [{id: 'p0', ...transfers[0]}];
		const after = settleUp(netBalances(4, expenses, payments));
		expect(after).toHaveLength(transfers.length - 1);
		expect(after).toEqual(transfers.slice(1));
	});

	it('paying everything leaves everyone even', () => {
		const expenses = demoExpenses();
		const payments = settleUp(netBalances(4, expenses)).map((t, i) => ({id: `p${i}`, ...t}));
		expect(netBalances(4, expenses, payments)).toEqual([0, 0, 0, 0]);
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
		expect(rawDebts(demoExpenses())).toHaveLength(10);
		expect(settleUp(netBalances(DEMO_PEOPLE.length, demoExpenses()))).toHaveLength(3);
	});
});

describe('URL state', () => {
	const state: AppState = {
		people: DEMO_PEOPLE,
		expenses: [
			...demoExpenses(),
			{id: 'e10', description: 'Taxi', amount: 3000, paidBy: 3, splitAmong: [0, 3], split: {kind: 'shares', values: [2, 1]}},
			{id: 'e11', description: 'Wine', amount: 2000, paidBy: 1, splitAmong: [1, 2], split: {kind: 'percent', values: [2500, 7500]}},
			{id: 'e12', description: 'Gift', amount: 1500, paidBy: 2, splitAmong: [0, 1], split: {kind: 'exact', values: [1000, 500]}},
		],
		payments: [{id: 'p0', from: 3, to: 0, amount: 5000}],
	};

	it('round-trips every split type and payments through the link', async () => {
		const hash = await encodeState(state);
		expect(hash).toMatch(/^s=[A-Za-z0-9_-]+$/);
		expect(await decodeState('#' + hash)).toEqual(state);
	});

	it('still opens links made by v1', async () => {
		const V1_LINK =
			'#s=ZY_LasMwEEV_xdz1XUjyg9S7NCUl0ED3wgshJq1QIxvZCSSl_17cUIqb5czhvj5xRquJAa3FOjkQe5djD-LlFOdzd3bJoSMErbVYDy5PR0kTWBqlFBWtoqZh2XW0eM69lxxkBJtqNZMF3p7kA6xXlaJZkqeQkmRQa9PcuW4l50sxBR9lGsGqUXfOm_5wEAEfGsVyRrf3zkvhs7gjqI36Sf3TPIrz78XgcgzpDdT17x5zq5RDiiNYznX_xb2G69WBla6XS7qvbw';
		const decoded = await decodeState(V1_LINK);
		expect(decoded?.people).toEqual(DEMO_PEOPLE);
		expect(decoded?.expenses).toHaveLength(10);
		expect(decoded?.payments).toEqual([]);
	});

	it('ignores unrelated hashes and rejects tampered data', async () => {
		expect(await decodeState('#about')).toBeNull();
		const badIndex = await encodeState({people: ['A'], expenses: [exp(100, 5, [0])], payments: []});
		await expect(decodeState(badIndex)).rejects.toThrow();
		const badSplit = await encodeState({
			people: ['A', 'B'],
			expenses: [exp(100, 0, [0, 1], {kind: 'percent', values: [5000, 4000]})],
			payments: [],
		});
		await expect(decodeState(badSplit)).rejects.toThrow();
		const selfPayment = await encodeState({people: ['A', 'B'], expenses: [], payments: [{id: 'p', from: 1, to: 1, amount: 5}]});
		await expect(decodeState(selfPayment)).rejects.toThrow();
	});
});

describe('formatting', () => {
	it('formats euros', () => expect(formatCents(123456)).toBe('€1,234.56'));

	it('builds a chat-ready summary', () => {
		const text = settleSummary(['Ana', 'Ivana'], [{from: 1, to: 0, amount: 16962}], 'https://x.test/#s=abc');
		expect(text).toBe('💸 Settle up (SplitFree)\nIvana → Ana: €169.62\n\nDetails: https://x.test/#s=abc');
		expect(settleSummary(['Ana'], [], 'u')).toContain('Everyone is even');
	});
});
