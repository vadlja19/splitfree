import {useEffect, useState} from 'react';
import QRCode from 'qrcode';
import {copyText} from '../lib/clipboard';

/** Copy the current URL (which contains the whole group), or show it as a QR code. */
export function ShareBar() {
	const [copied, setCopied] = useState(false);
	const [qr, setQr] = useState<string | null>(null);

	const share = async () => {
		await copyText(location.href);
		setCopied(true);
		setTimeout(() => setCopied(false), 2200);
	};

	const showQr = async () => {
		const svg = await QRCode.toString(location.href, {margin: 2, errorCorrectionLevel: 'M', color: {dark: '#09090b', light: '#ffffff'}});
		setQr(svg);
	};

	useEffect(() => {
		if (!qr) return;
		const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setQr(null);
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	}, [qr]);

	return (
		<>
			<div className="sharebar">
				<div className="sharebar-inner">
					<button className="primary share" onClick={share} data-testid="share">
						{copied ? '✓ Link copied' : 'Copy share link'}
					</button>
					<button className="qr-btn" onClick={showQr} aria-label="Show QR code" data-testid="qr">
						<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
							<rect x="3" y="3" width="7" height="7" rx="1" />
							<rect x="14" y="3" width="7" height="7" rx="1" />
							<rect x="3" y="14" width="7" height="7" rx="1" />
							<path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3" />
						</svg>
					</button>
				</div>
			</div>
			{qr && (
				<div className="modal" role="dialog" aria-label="QR code for this group" onClick={() => setQr(null)}>
					<div className="modal-card" onClick={(e) => e.stopPropagation()}>
						<div className="qr" dangerouslySetInnerHTML={{__html: qr}} />
						<p className="muted small">Scan to open this group on another phone.</p>
						<button onClick={() => setQr(null)}>Close</button>
					</div>
				</div>
			)}
		</>
	);
}
