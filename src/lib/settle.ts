import {allocate, type Cents} from './money';
import {toBase} from './currency';

/**
 * How an expense is divided among `splitAmong`. Arrays line up with `splitAmong`.
 * - equal:   everyone pays the same (leftover units go to the first people)
 * - shares:  in proportion to whole-number shares, e.g. [2, 1, 1]
 * - percent: basis points (1% = 100) that must add up to 10000
 * - exact:   minor units per person (in the expense's currency) that must add up to the amount
 */
export type SplitSpec =
	| {kind: 'equal'}
	| {kind: 'shares'; values: number[]}
	| {kind: 'percent'; values: number[]}
	| {kind: 'exact'; values: Cents[]};

export type Expense = {
	id: string;
	description: string;
	/** In minor units of `currency` (the group's base currency when omitted). */
	amount: Cents;
	currency?: string;
	/** Index into the people array. */
	paidBy: number;
	/** Indexes of everyone sharing this expense (may include the payer). */
	splitAmong: number[];
	split?: SplitSpec;
};

/** Money that moved directly between two people, in the base currency. */
export type Payment = {id: string; from: number; to: number; amount: Cents};

export type Transfer = {from: number; to: number; amount: Cents};

/** Base currency plus exchange rates (units of each currency per 1 base, scaled). */
export type Money = {base: string; rates: Record<string, number>};

const DEFAULT_MONEY: Money = {base: 'EUR', rates: {}};

/** Returns an error message if the split can't be applied, otherwise null. */
export function validateSplit(amount: Cents, splitAmong: number[], split: SplitSpec = {kind: 'equal'}): string | null {
	if (splitAmong.length === 0) return 'Pick at least one person';
	if (split.kind === 'equal') return null;
	if (split.values.length !== splitAmong.length) return 'Every person needs a value';
	if (!split.values.every((v) => Number.isInteger(v) && v >= 0)) return 'Values must be whole, non-negative numbers';
	const sum = split.values.reduce((a, b) => a + b, 0);
	if (split.kind === 'shares' && sum === 0) return 'Give at least one person a share';
	if (split.kind === 'percent' && sum !== 10000) return `Percentages add up to ${sum / 100}%, not 100%`;
	if (split.kind === 'exact' && sum !== amount) return 'Amounts don’t add up to the total';
	return null;
}

/** The expense amount converted to the base currency. */
export function amountInBase(e: Pick<Expense, 'amount' | 'currency'>, money: Money = DEFAULT_MONEY): Cents {
	return toBase(e.amount, e.currency ?? money.base, money.base, money.rates[e.currency ?? money.base]);
}

/**
 * What each person in `splitAmong` owes for this expense, in the base currency.
 * The amount is converted once, then divided with one allocation, so the parts
 * always add up to the converted total exactly (exact amounts become weights).
 */
export function shares(e: Pick<Expense, 'amount' | 'currency' | 'splitAmong' | 'split'>, money: Money = DEFAULT_MONEY): Cents[] {
	const split = e.split ?? {kind: 'equal'};
	const err = validateSplit(e.amount, e.splitAmong, split);
	if (err) throw new Error(err);
	const total = amountInBase(e, money);
	const weights = split.kind === 'equal' ? e.splitAmong.map(() => 1) : split.values;
	// An exact split of 0 for everyone can only happen on a 0 amount, which is rejected earlier.
	return allocate(total, weights);
}

/**
 * Net balance per person in the base currency: what they paid minus what they
 * owe, adjusted for payments already made. Positive = should receive. Sums to 0.
 */
export function netBalances(peopleCount: number, expenses: Expense[], payments: Payment[] = [], money: Money = DEFAULT_MONEY): Cents[] {
	const balances = new Array<Cents>(peopleCount).fill(0);
	for (const e of expenses) {
		balances[e.paidBy] += amountInBase(e, money);
		shares(e, money).forEach((owed, i) => {
			balances[e.splitAmong[i]] -= owed;
		});
	}
	for (const p of payments) {
		balances[p.from] += p.amount;
		balances[p.to] -= p.amount;
	}
	return balances;
}

/**
 * Every "A owes B" pair implied by the raw expenses, before simplifying.
 * This is what people would pay if they settled each expense separately.
 */
export function rawDebts(expenses: Expense[], money: Money = DEFAULT_MONEY): Transfer[] {
	const owed = new Map<string, Cents>();
	for (const e of expenses) {
		shares(e, money).forEach((amount, i) => {
			const person = e.splitAmong[i];
			if (person === e.paidBy || amount === 0) return;
			const key = `${person}>${e.paidBy}`;
			owed.set(key, (owed.get(key) ?? 0) + amount);
		});
	}
	return [...owed].map(([key, amount]) => {
		const [from, to] = key.split('>').map(Number);
		return {from, to, amount};
	});
}

/**
 * Greedy settle-up: repeatedly let the biggest debtor pay the biggest creditor
 * as much as possible. Each step zeroes out at least one person, so it finishes
 * in at most (people - 1) transfers, and money only moves from people who owe
 * to people who are owed. Ties are broken by index so results are deterministic.
 */
export function settleUp(balances: Cents[]): Transfer[] {
	const creditors = balances.map((b, i) => ({i, b})).filter((x) => x.b > 0);
	const debtors = balances.map((b, i) => ({i, b: -b})).filter((x) => x.b > 0);
	const byAmount = (a: {i: number; b: number}, z: {i: number; b: number}) => z.b - a.b || a.i - z.i;
	const transfers: Transfer[] = [];

	while (creditors.length > 0 && debtors.length > 0) {
		creditors.sort(byAmount);
		debtors.sort(byAmount);
		const c = creditors[0];
		const d = debtors[0];
		const amount = Math.min(c.b, d.b);
		transfers.push({from: d.i, to: c.i, amount});
		c.b -= amount;
		d.b -= amount;
		if (c.b === 0) creditors.shift();
		if (d.b === 0) debtors.shift();
	}
	return transfers;
}
