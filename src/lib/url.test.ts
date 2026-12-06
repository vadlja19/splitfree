import {describe, expect, it} from 'vitest';
import {decodeState, encodeState, type AppState} from './urlState';
import {DEMO_EXPENSES, DEMO_PEOPLE} from './demo';

const people = DEMO_PEOPLE.map((name) => ({name}));
const demo = () => DEMO_EXPENSES.map((e, i) => ({...e, id: `e${i}`}));

describe('URL state', () => {
	const state: AppState = {
		name: 'Hvar weekend',
		base: 'EUR',
		rates: {HUF: 400_000_000},
		people: [{name: 'Ana', revolut: 'anak', paypal: 'ana.k'}, ...people.slice(1)],
		expenses: [
			...demo(),
			{id: 'e10', description: 'Taxi', amount: 3000, paidBy: 3, splitAmong: [0, 3], split: {kind: 'shares', values: [2, 1]}},
			{id: 'e11', description: 'Wine', amount: 2000, paidBy: 1, splitAmong: [1, 2], split: {kind: 'percent', values: [2500, 7500]}},
			{id: 'e12', description: 'Gift', amount: 1500, paidBy: 2, splitAmong: [0, 1], split: {kind: 'exact', values: [1000, 500]}},
			{id: 'e13', description: 'Lángos', amount: 2_400, currency: 'HUF', paidBy: 0, splitAmong: [0, 1, 2, 3]},
		],
		payments: [{id: 'p0', from: 3, to: 0, amount: 5000}],
	};

	it('round-trips name, currencies, handles, every split type and payments', async () => {
		const hash = await encodeState(state);
		expect(hash).toMatch(/^s=[A-Za-z0-9_-]+$/);
		expect(await decodeState('#' + hash)).toEqual(state);
	});

	it('still opens links made by v1', async () => {
		const V1_LINK =
			'#s=ZY_LasMwEEV_xdz1XUjyg9S7NCUl0ED3wgshJq1QIxvZCSSl_17cUIqb5czhvj5xRquJAa3FOjkQe5djD-LlFOdzd3bJoSMErbVYDy5PR0kTWBqlFBWtoqZh2XW0eM69lxxkBJtqNZMF3p7kA6xXlaJZkqeQkmRQa9PcuW4l50sxBR9lGsGqUXfOm_5wEAEfGsVyRrf3zkvhs7gjqI36Sf3TPIrz78XgcgzpDdT17x5zq5RDiiNYznX_xb2G69WBla6XS7qvbw';
		const decoded = await decodeState(V1_LINK);
		expect(decoded?.people).toEqual(people);
		expect(decoded?.expenses).toHaveLength(10);
		expect(decoded?.base).toBe('EUR');
		expect(decoded?.payments).toEqual([]);
	});

	it('ignores unrelated hashes and rejects tampered data', async () => {
		expect(await decodeState('#about')).toBeNull();
		const base = {name: '', base: 'EUR', rates: {}, payments: []};
		const bad = [
			{...base, people: [{name: 'A'}], expenses: [{id: 'x', description: 't', amount: 100, paidBy: 5, splitAmong: [0]}]},
			{...base, people: [{name: 'A'}, {name: 'B'}], expenses: [{id: 'x', description: 't', amount: 100, paidBy: 0, splitAmong: [0, 1], split: {kind: 'percent' as const, values: [5000, 4000]}}]},
			{...base, people: [{name: 'A'}, {name: 'B'}], expenses: [], payments: [{id: 'p', from: 1, to: 1, amount: 5}]},
			// Foreign currency without a rate
			{...base, people: [{name: 'A'}], expenses: [{id: 'x', description: 't', amount: 100, currency: 'USD', paidBy: 0, splitAmong: [0]}]},
		];
		for (const s of bad) await expect(decodeState(await encodeState(s as AppState))).rejects.toThrow();
	});

	it('sanitises payment handles from the link', async () => {
		const s: AppState = {name: '', base: 'EUR', rates: {}, people: [{name: 'A', paypal: 'x"><img src=x>'}], expenses: [], payments: []};
		const decoded = await decodeState(await encodeState(s));
		expect(decoded?.people[0].paypal).toBe('ximgsrcx');
	});
});
