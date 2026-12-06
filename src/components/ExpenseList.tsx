import {formatCents} from '../lib/money';
import type {Expense, Payment} from '../lib/settle';

type Props = {
	people: string[];
	expenses: Expense[];
	payments: Payment[];
	editingId: string | null;
	onEdit: (id: string) => void;
	onRemove: (id: string) => void;
	onRemovePayment: (id: string) => void;
};

const splitLabel = (e: Expense, peopleCount: number) => {
	const n = e.splitAmong.length;
	switch (e.split?.kind) {
		case 'shares':
			return `by shares (${n})`;
		case 'percent':
			return `by % (${n})`;
		case 'exact':
			return `exact amounts (${n})`;
		default:
			return n === peopleCount ? 'split by all' : `split by ${n}`;
	}
};

export function ExpenseList({people, expenses, payments, editingId, onEdit, onRemove, onRemovePayment}: Props) {
	if (expenses.length === 0 && payments.length === 0) return null;
	return (
		<section className="card">
			{payments.length > 0 && (
				<>
					<h2>Payments</h2>
					<ul className="expenses">
						{[...payments].reverse().map((p) => (
							<li key={p.id} className="payment">
								<div>
									<div className="desc">
										{people[p.from]} paid {people[p.to]}
									</div>
									<div className="muted small">settled</div>
								</div>
								<span className="mono accent">{formatCents(p.amount)}</span>
								<button className="x" aria-label={`Undo payment from ${people[p.from]}`} onClick={() => onRemovePayment(p.id)}>
									×
								</button>
							</li>
						))}
					</ul>
				</>
			)}
			{expenses.length > 0 && (
				<>
					<h2>Expenses</h2>
					<ul className="expenses">
						{[...expenses].reverse().map((e) => (
							<li key={e.id} className={e.id === editingId ? 'is-editing' : ''}>
								<button className="row-main" onClick={() => onEdit(e.id)} aria-label={`Edit ${e.description}`}>
									<div className="desc">{e.description}</div>
									<div className="muted small">
										{people[e.paidBy]} paid · {splitLabel(e, people.length)}
									</div>
								</button>
								<span className="mono">{formatCents(e.amount)}</span>
								<button className="x" aria-label={`Remove ${e.description}`} onClick={() => onRemove(e.id)}>
									×
								</button>
							</li>
						))}
					</ul>
					<p className="muted small tip">Tap an expense to edit it.</p>
				</>
			)}
		</section>
	);
}
