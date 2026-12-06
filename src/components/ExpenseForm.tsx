import {useState} from 'react';
import {parseCents} from '../lib/money';
import type {Expense} from '../lib/settle';

type Props = {people: string[]; onAdd: (e: Omit<Expense, 'id'>) => void};

export function ExpenseForm({people, onAdd}: Props) {
	const [description, setDescription] = useState('');
	const [amount, setAmount] = useState('');
	const [paidBy, setPaidBy] = useState(0);
	const [split, setSplit] = useState<number[] | null>(null); // null = everyone

	const splitAmong = split ?? people.map((_, i) => i);
	const cents = parseCents(amount);
	const valid = cents !== null && splitAmong.length > 0 && paidBy < people.length;

	const toggle = (i: number) => {
		const next = splitAmong.includes(i) ? splitAmong.filter((x) => x !== i) : [...splitAmong, i].sort((a, b) => a - b);
		setSplit(next.length === people.length ? null : next);
	};

	const submit = (e: React.FormEvent) => {
		e.preventDefault();
		if (!valid) return;
		onAdd({description: description.trim() || 'Expense', amount: cents!, paidBy, splitAmong});
		setDescription('');
		setAmount('');
		setSplit(null);
	};

	return (
		<form className="card" onSubmit={submit} aria-label="Add expense">
			<h2>Add expense</h2>
			<div className="row">
				<input
					aria-label="Description"
					placeholder="What for?"
					value={description}
					onChange={(e) => setDescription(e.target.value)}
				/>
				<input
					aria-label="Amount"
					className="amount mono"
					placeholder="€0.00"
					inputMode="decimal"
					value={amount}
					onChange={(e) => setAmount(e.target.value)}
				/>
			</div>

			<div className="label">Paid by</div>
			<div className="chips" role="radiogroup" aria-label="Paid by">
				{people.map((p, i) => (
					<button
						type="button"
						key={p}
						role="radio"
						aria-checked={paidBy === i}
						className={`chip ${paidBy === i ? 'on' : ''}`}
						onClick={() => setPaidBy(i)}
					>
						{p}
					</button>
				))}
			</div>

			<div className="label">
				Split between <span className="muted">({split ? splitAmong.length : 'everyone'})</span>
			</div>
			<div className="chips" aria-label="Split between">
				{people.map((p, i) => (
					<button
						type="button"
						key={p}
						aria-pressed={splitAmong.includes(i)}
						className={`chip ${splitAmong.includes(i) ? 'on' : ''}`}
						onClick={() => toggle(i)}
					>
						{p}
					</button>
				))}
			</div>

			<button type="submit" className="primary" disabled={!valid}>
				Add expense
			</button>
		</form>
	);
}
