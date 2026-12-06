import {useState} from 'react';
import {useApp} from '../lib/app';
import type {RecentGroup} from '../lib/recent';

type Props = {
	hasGroup: boolean;
	hasExpenses: boolean;
	recent: RecentGroup[];
	onNewRound: () => void;
	onNewGroup: () => void;
	onOpen: (hash: string) => void;
};

/** Settings section: start over safely (with a confirm step) and reopen recent groups. */
export function GroupReset({hasGroup, hasExpenses, recent, onNewRound, onNewGroup, onOpen}: Props) {
	const {t, locale} = useApp();
	const [confirm, setConfirm] = useState<'round' | 'group' | null>(null);
	const date = (ms: number) => new Intl.DateTimeFormat(locale, {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}).format(ms);

	return (
		<div className="group-reset">
			{hasGroup && (
				<>
					<span className="label">{t('startOver')}</span>
					{confirm ? (
						<div className="confirm-box" role="alertdialog" aria-label={t('areYouSure')}>
							<strong>{confirm === 'round' ? t('newRound') : t('newGroup')}?</strong>
							<p className="small muted">{confirm === 'round' ? t('newRoundHint') : t('newGroupHint')}</p>
							<p className="small accent">{t('resetSafe')}</p>
							<div className="row">
								<button type="button" onClick={() => setConfirm(null)}>
									{t('cancel')}
								</button>
								<button
									type="button"
									className="danger grow"
									onClick={() => {
										const kind = confirm;
										setConfirm(null);
										if (kind === 'round') onNewRound();
										else onNewGroup();
									}}
								>
									{confirm === 'round' ? t('newRound') : t('newGroup')}
								</button>
							</div>
						</div>
					) : (
						<div className="reset-actions">
							<button type="button" disabled={!hasExpenses} onClick={() => setConfirm('round')}>
								<span>↻ {t('newRound')}</span>
								<span className="small muted">{t('newRoundShort')}</span>
							</button>
							<button type="button" onClick={() => setConfirm('group')}>
								<span>＋ {t('newGroup')}</span>
								<span className="small muted">{t('newGroupShort')}</span>
							</button>
						</div>
					)}
				</>
			)}

			{recent.length > 0 && (
				<>
					<span className="label">{t('recentGroups')}</span>
					<ul className="recent-list">
						{recent.map((g) => (
							<li key={g.hash + g.savedAt}>
								<button type="button" className="recent-item" onClick={() => onOpen(g.hash)}>
									<span className="item-title">{g.name || t('groupPlaceholder')}</span>
									<span className="item-sub">
										{t('peopleExpenses', {p: g.people, e: g.expenses})} · {date(g.savedAt)}
									</span>
								</button>
							</li>
						))}
					</ul>
					<p className="small muted">{t('recentHint')}</p>
				</>
			)}
		</div>
	);
}
