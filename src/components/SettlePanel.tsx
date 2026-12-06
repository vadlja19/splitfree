import {useState} from 'react';
import {useApp} from '../lib/app';
import {copyText} from '../lib/clipboard';
import {minorDigits} from '../lib/money';
import {paypalLink, revolutLink} from '../lib/payLinks';
import type {Transfer} from '../lib/settle';
import {settleSummary} from '../lib/summary';
import type {Person} from '../lib/urlState';
import {Avatar} from './Avatar';

type Props = {people: Person[]; transfers: Transfer[]; rawCount: number; onMarkPaid: (t: Transfer) => void};

export function SettlePanel({people, transfers, rawCount, onMarkPaid}: Props) {
	const {t, fmt, base} = useApp();
	const [copied, setCopied] = useState(false);
	const [payOpen, setPayOpen] = useState<string | null>(null);
	const [note, setNote] = useState('');

	const copySummary = async () => {
		await copyText(
			settleSummary(
				people.map((p) => p.name),
				transfers,
				location.href,
				(m) => fmt(m),
				{title: t('summaryTitle'), even: t('everyoneEven'), details: t('details')},
			),
		);
		setCopied(true);
		setTimeout(() => setCopied(false), 2000);
	};

	return (
		<section className="card settle" data-testid="settle">
			<div className="settle-head">
				<h3>{t('settleUp')}</h3>
				<span className="mono ratio">
					{t('ious', {a: rawCount, b: transfers.length, payments: transfers.length === 1 ? t('payment1') : t('paymentsWord')})
						.split(/(\d+)/)
						.map((part, i) =>
							/^\d+$/.test(part) ? (
								<span key={i} className={i === 1 ? 'amber' : 'accent'}>
									{part}
								</span>
							) : (
								part
							),
						)}
				</span>
			</div>
			{transfers.length === 0 ? (
				<p className="muted">{t('everyoneEven')}</p>
			) : (
				<ul className="transfers">
					{transfers.map((tr) => {
						const key = `${tr.from}-${tr.to}`;
						const to = people[tr.to];
						const canPay = Boolean(to.paypal || to.revolut);
						return (
							<li key={key}>
								<div className="transfer-main">
									<Avatar name={people[tr.from].name} index={tr.from} />
									<span className="name">{people[tr.from].name}</span>
									<span className="arrow" aria-label="pays">
										→
									</span>
									<Avatar name={to.name} index={tr.to} />
									<span className="name">{to.name}</span>
									<span className="mono amt">{fmt(tr.amount)}</span>
								</div>
								<div className="transfer-actions">
									{canPay && (
										<button className="pill-btn" onClick={() => setPayOpen(payOpen === key ? null : key)} aria-expanded={payOpen === key}>
											{t('pay')}
										</button>
									)}
									<button className="pill-btn ok" onClick={() => onMarkPaid(tr)} aria-label={`Mark ${people[tr.from].name} paid ${to.name} ${fmt(tr.amount)}`}>
										{t('paid')}
									</button>
								</div>
								{payOpen === key && (
									<div className="pay-menu">
										{to.paypal && (
											<a className="pay-link paypal" href={paypalLink(to.paypal, tr.amount, base)} target="_blank" rel="noopener noreferrer">
												PayPal · {fmt(tr.amount)}
											</a>
										)}
										{to.revolut && (
											<a
												className="pay-link revolut"
												href={revolutLink(to.revolut)}
												target="_blank"
												rel="noopener noreferrer"
												onClick={() => {
													void copyText((tr.amount / 10 ** minorDigits(base)).toFixed(minorDigits(base)));
													setNote(t('revolutNote', {name: to.name, x: fmt(tr.amount)}));
												}}
											>
												Revolut
											</a>
										)}
										{note && <p className="small muted">{note}</p>}
									</div>
								)}
							</li>
						);
					})}
				</ul>
			)}
			<button className="ghost small-btn" onClick={copySummary} data-testid="copy-summary">
				{copied ? t('summaryCopied') : t('copyText')}
			</button>
		</section>
	);
}
