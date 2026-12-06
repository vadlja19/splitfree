import {useState} from 'react';
import {formatCents} from '../lib/money';
import {Avatar} from './Avatar';

type Props = {people: string[]; balances: number[]; onAdd: (name: string) => void};

export function People({people, balances, onAdd}: Props) {
	const [name, setName] = useState('');
	const submit = (e: React.FormEvent) => {
		e.preventDefault();
		const trimmed = name.trim();
		if (trimmed) onAdd(trimmed.slice(0, 24));
		setName('');
	};

	return (
		<section className="card">
			<h2>Who's in?</h2>
			{people.length > 0 && (
				<ul className="people">
					{people.map((p, i) => {
						const b = balances[i] ?? 0;
						return (
							<li key={p}>
								<Avatar name={p} index={i} />
								<span className="name">{p}</span>
								<span className={`bal mono ${b > 0 ? 'pos' : b < 0 ? 'neg' : ''}`}>
									{b === 0 ? 'even' : (b > 0 ? '+' : '−') + formatCents(Math.abs(b))}
								</span>
							</li>
						);
					})}
				</ul>
			)}
			<form className="row" onSubmit={submit}>
				<input
					aria-label="Person name"
					placeholder={people.length === 0 ? 'Add the first person' : 'Add someone'}
					value={name}
					onChange={(e) => setName(e.target.value)}
					enterKeyHint="done"
				/>
				<button type="submit" disabled={!name.trim()}>
					Add
				</button>
			</form>
		</section>
	);
}
