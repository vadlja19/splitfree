import {RATE_SCALE, toBase} from './currency';
import type {Expense} from './settle';
import type {AppState} from './urlState';

/**
 * Switches a group to a new base currency without rewriting history.
 *
 * `rate` = units of the NEW currency per 1 unit of the OLD one, scaled by
 * RATE_SCALE (e.g. 1 EUR = 1.08 USD -> 1_080_000).
 *
 * - Expenses keep their original amount and currency: old-base expenses simply
 *   become foreign expenses in the old currency; expenses already in the new
 *   currency become base expenses.
 * - Every exchange rate is re-expressed against the new base (BigInt, rounded).
 * - Recorded payments are converted once into the new base.
 * Balances still add up to exactly zero afterwards.
 */
export function rebaseState(state: AppState, newBase: string, rate: number): AppState {
	const oldBase = state.base;
	if (newBase === oldBase) return state;
	if (!Number.isSafeInteger(rate) || rate <= 0) throw new Error('Rate must be positive');

	const S = BigInt(RATE_SCALE);
	const R = BigInt(rate);
	const div = (num: bigint, den: bigint) => Number((num * 2n + den) / (2n * den)); // round half up

	// units of X per 1 NEW = (units of X per 1 OLD) / (units of NEW per 1 OLD)
	const rates: Record<string, number> = {};
	for (const [code, r] of Object.entries(state.rates)) {
		if (code === newBase || code === oldBase) continue;
		rates[code] = Math.max(1, div(BigInt(r) * S, R));
	}
	rates[oldBase] = Math.max(1, div(S * S, R));

	const expenses = state.expenses.map((e): Expense => {
		const currency = e.currency ?? oldBase;
		const rest: Expense = {...e};
		delete rest.currency;
		return currency === newBase ? rest : {...rest, currency};
	});

	// Drop rates no expense uses any more (keeps links short), except the old base.
	const used = new Set(expenses.map((e) => e.currency).filter(Boolean));
	for (const code of Object.keys(rates)) if (!used.has(code) && code !== oldBase) delete rates[code];
	if (!used.has(oldBase)) delete rates[oldBase];

	const payments = state.payments
		.map((p) => ({...p, amount: toBase(p.amount, oldBase, newBase, div(S * S, R))}))
		.filter((p) => p.amount > 0);

	return {...state, base: newBase, rates, expenses, payments};
}
