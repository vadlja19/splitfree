import {useState} from 'react';
import {useApp} from '../lib/app';
import {cleanHandle} from '../lib/payLinks';
import type {Person} from '../lib/urlState';
import {Sheet} from './Sheet';

type Props = {person: Person; taken: string[]; onSave: (p: Person) => void; onClose: () => void};

/** Rename a person and add optional Revolut / PayPal usernames for the Pay button. */
export function PersonSheet({person, taken, onSave, onClose}: Props) {
	const {t} = useApp();
	const [name, setName] = useState(person.name);
	const [revolut, setRevolut] = useState(person.revolut ?? '');
	const [paypal, setPaypal] = useState(person.paypal ?? '');
	const clash = name.trim() !== person.name && taken.includes(name.trim());

	return (
		<Sheet title={t('editPerson')} onClose={onClose}>
			<form
				className="form"
				onSubmit={(e) => {
					e.preventDefault();
					if (!name.trim() || clash) return;
					const p: Person = {name: name.trim().slice(0, 24)};
					if (cleanHandle(revolut)) p.revolut = cleanHandle(revolut);
					if (cleanHandle(paypal)) p.paypal = cleanHandle(paypal);
					onSave(p);
				}}
			>
				<label className="field">
					<span className="label">{t('name')}</span>
					<input aria-label={t('name')} value={name} onChange={(e) => setName(e.target.value)} maxLength={24} />
				</label>
				<span className="label">{t('payHandles')}</span>
				<p className="small muted">{t('payHandlesHint', {name: name || person.name})}</p>
				<label className="handle">
					<span className="mono small muted">revolut.me/</span>
					<input aria-label="Revolut username" placeholder="username" value={revolut} onChange={(e) => setRevolut(e.target.value)} autoCapitalize="off" autoCorrect="off" />
				</label>
				<label className="handle">
					<span className="mono small muted">paypal.me/</span>
					<input aria-label="PayPal username" placeholder="username" value={paypal} onChange={(e) => setPaypal(e.target.value)} autoCapitalize="off" autoCorrect="off" />
				</label>
				<button type="submit" className="primary block" disabled={!name.trim() || clash}>
					{t('save')}
				</button>
			</form>
		</Sheet>
	);
}
