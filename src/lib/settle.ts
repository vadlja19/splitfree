import {allocate, type Cents} from './money';

/**
 * How an expense is divided among `splitAmong`. Arrays line up with `splitAmong`.
 * - equal:   everyone pays the same (leftover cents go to the first people)
 * - shares:  in proportion to whole-number shares, e.g. [2, 1, 1]
 * - percent: basis points (1% = 100) that must add up to 10000
 * - exact:   cents per person that must add up to the expense amount
 */
export type SplitSpec =
	| {kind: 'equal'}
	| {kind: 'shares'; values: number[]}
	| {kind: 'percent'; values: number[]}
	| {kind: 'exact'; values: Cents[]};

export type Expense = {
	id: string;
	description: string;
	amount: Cents;
	/** Index into the people array. */
	paidBy: number;
	/** Indexes of everyone sharing this expense (may include the payer). */
	splitAmong: number[];
	split?: SplitSpec;
};

/** Money that moved directly between two people to settle a debt. */
export type Payment = {id: string; from: number; to: number; amount: Cents};

export type Transfer = {from: number; to: number; amount: Cents};

/** Returns an error message if the split can't be applied, otherwise null. */
export function validateSplit(amount: Cents, splitAmong: number[], split: SplitSpec = {kind: 'equal'}): string | null {
	if (splitAmong.length === 0) return 'Pick at least one person';
	if (split.kind === 'equal') return null;
	if (split.values.length !== splitAmong.length) return 'Every person needs a value';
	if (!split.values.every((v) => Number.isInteger(v) && v >= 0)) return 'Values must be whole, non-negative numbers';
	const sum = split.values.reduce((a, b) => a + b, 0);
	if (split.kind === 'shares' && sum === 0) return 'Give at least one person a share';
	if (split.kind === 'percent' && sum !== 10000) return `Percentages add up to ${sum / 100}%, not 100%`;
	if (split.kind === 'exact' && sum !== amount) return `Amounts add up to ${sum} cents, not ${amount}`;
	return null;
}

/** What each person in `splitAmong` owes for this expense. Always sums to the amount. */
export function shares(e: Pick<Expense, 'amount' | 'splitAmong' | 'split'>): Cents[] {
	const split = e.split ?? {kind: 'equal'};
	const err = validateSplit(e.amount, e.splitAmong, split);
	if (err) throw new Error(err);
	switch (split.kind) {
		case 'equal':
			return allocate(e.amount, e.splitAmong.map(() => 1));
		case 'shares':
		case 'percent':
			return allocate(e.amount, split.values);
		case 'exact':
			return [...split.values];
	}
}

/**
 * Net balance per person: what they paid minus what they owe, adjusted for
 * payments already made. Positive = should receive, negative = owes. Sums to 0.
 */
export function netBalances(peopleCount: number, expenses: Expense[], payments: Payment[] = []): Cents[] {
	const balances = new Array<Cents>(peopleCount).fill(0);
	for (const e of expenses) {
		balances[e.paidBy] += e.amount;
		shares(e).forEach((owed, i) => {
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
export function rawDebts(expenses: Expense[]): Transfer[] {
	const owed = new Map<string, Cents>();
	for (const e of expenses) {
		shares(e).forEach((amount, i) => {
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
