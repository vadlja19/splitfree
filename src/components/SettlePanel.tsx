import {useState} from 'react';
import {formatCents} from '../lib/money';
import type {Transfer} from '../lib/settle';
import {settleSummary} from '../lib/summary';
import {copyText} from '../lib/clipboard';
import {Avatar} from './Avatar';

type Props = {people: string[]; transfers: Transfer[]; rawCount: number; onMarkPaid: (t: Transfer) => void};

export function SettlePanel({people, transfers, rawCount, onMarkPaid}: Props) {
	const [copied, setCopied] = useState(false);

	const copySummary = async () => {
		await copyText(settleSummary(people, transfers, location.href));
		setCopied(true);
		setTimeout(() => setCopied(false), 2000);
	};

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
							<button
								className="paid"
								onClick={() => onMarkPaid(t)}
								aria-label={`Mark ${people[t.from]} paid ${people[t.to]} ${formatCents(t.amount)}`}
							>
								Paid
							</button>
						</li>
					))}
				</ul>
			)}
			<button className="ghost small-btn" onClick={copySummary} data-testid="copy-summary">
				{copied ? '✓ Summary copied' : 'Copy as text'}
			</button>
		</section>
	);
}
