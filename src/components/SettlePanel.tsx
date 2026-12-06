import {formatCents} from '../lib/money';
import type {Transfer} from '../lib/settle';
import {Avatar} from './Avatar';

type Props = {people: string[]; transfers: Transfer[]; rawCount: number};

export function SettlePanel({people, transfers, rawCount}: Props) {
	return (
		<section className="card settle" data-testid="settle">
			<div className="settle-head">
				<h2>Settle up</h2>
				<span className="mono ratio">
					<span className="amber">{rawCount}</span> IOUs → <span className="accent">{transfers.length}</span>{' '}
					{transfers.length === 1 ? 'payment' : 'payments'}
				</span>
			</div>
			{transfers.length === 0 ? (
				<p className="muted">Everyone is even. 🎉</p>
			) : (
				<ul className="transfers">
					{transfers.map((t) => (
						<li key={`${t.from}-${t.to}`}>
							<Avatar name={people[t.from]} index={t.from} />
							<span className="name">{people[t.from]}</span>
							<span className="arrow" aria-label="pays">
								→
							</span>
							<Avatar name={people[t.to]} index={t.to} />
							<span className="name">{people[t.to]}</span>
							<span className="mono amt">{formatCents(t.amount)}</span>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}
