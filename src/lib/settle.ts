import {splitEvenly, type Cents} from './money';

export type Expense = {
	id: string;
	description: string;
	amount: Cents;
	/** Index into the people array. */
	paidBy: number;
	/** Indexes of everyone sharing this expense (may include the payer). */
	splitAmong: number[];
};

export type Transfer = {from: number; to: number; amount: Cents};

/**
 * Net balance per person: what they paid minus what they owe.
 * Positive = they should receive money, negative = they owe money.
 * Always sums to exactly 0.
 */
export function netBalances(peopleCount: number, expenses: Expense[]): Cents[] {
	const balances = new Array<Cents>(peopleCount).fill(0);
	for (const e of expenses) {
		const shares = splitEvenly(e.amount, e.splitAmong.length);
		balances[e.paidBy] += e.amount;
		e.splitAmong.forEach((person, i) => {
			balances[person] -= shares[i];
		});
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
		const shares = splitEvenly(e.amount, e.splitAmong.length);
		e.splitAmong.forEach((person, i) => {
			if (person === e.paidBy || shares[i] === 0) return;
			const key = `${person}>${e.paidBy}`;
			owed.set(key, (owed.get(key) ?? 0) + shares[i]);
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
