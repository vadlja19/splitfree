import {useEffect, useState} from 'react';
import QRCode from 'qrcode';
import {useApp} from '../lib/app';
import {copyText} from '../lib/clipboard';
import {Sheet} from './Sheet';

/** Share the group: copy the link or show it as a QR code. */
export function ShareSheet({onClose}: {onClose: () => void}) {
	const {t} = useApp();
	const [copied, setCopied] = useState(false);
	const [qr, setQr] = useState('');

	useEffect(() => {
		QRCode.toString(location.href, {margin: 2, errorCorrectionLevel: 'M', color: {dark: '#09090b', light: '#ffffff'}}).then(setQr);
	}, []);

	return (
		<Sheet title={t('share')} onClose={onClose}>
			<div className="share-body">
				<div className="qr" aria-label={t('showQr')} dangerouslySetInnerHTML={{__html: qr}} />
				<p className="small muted center">{t('qrScan')}</p>
				<button
					className="primary block"
					data-testid="share"
					onClick={async () => {
						await copyText(location.href);
						setCopied(true);
						setTimeout(() => setCopied(false), 2200);
					}}
				>
					{copied ? t('linkCopied') : t('copyLink')}
				</button>
			</div>
		</Sheet>
	);
}
