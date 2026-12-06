import {formatCents} from '../lib/money';
import type {Expense} from '../lib/settle';

type Props = {people: string[]; expenses: Expense[]; onRemove: (id: string) => void};

export function ExpenseList({people, expenses, onRemove}: Props) {
	if (expenses.length === 0) return null;
	return (
		<section className="card">
			<h2>Expenses</h2>
			<ul className="expenses">
				{[...expenses].reverse().map((e) => (
					<li key={e.id}>
						<div>
							<div className="desc">{e.description}</div>
							<div className="muted small">
								{people[e.paidBy]} paid ·{' '}
								{e.splitAmong.length === people.length ? 'split by all' : `split by ${e.splitAmong.length}`}
							</div>
						</div>
						<span className="mono">{formatCents(e.amount)}</span>
						<button className="x" aria-label={`Remove ${e.description}`} onClick={() => onRemove(e.id)}>
							×
						</button>
					</li>
				))}
			</ul>
		</section>
	);
}
