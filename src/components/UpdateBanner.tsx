import {useState} from 'react';
import {useApp} from '../lib/app';
import {useUpdateAvailable} from '../lib/update';

/** "New version available" banner. Refresh reloads; the service worker serves the new page when online. */
export function UpdateBanner() {
	const {t, lang} = useApp();
	const release = useUpdateAvailable();
	const [dismissed, setDismissed] = useState<string | null>(null);
	if (!release || dismissed === release.version) return null;
	const notes = release.notes?.[lang] ?? release.notes?.en;

	return (
		<div className="update-banner" role="status" data-testid="update-banner">
			<div className="update-text">
				<strong>{t('updateAvailable')}</strong>
				{notes && <span>{notes}</span>}
			</div>
			<button className="primary update-btn" onClick={() => location.reload()}>
				{t('refresh')}
			</button>
			<button className="x" aria-label={t('later')} onClick={() => setDismissed(release.version)}>
				×
			</button>
		</div>
	);
}
