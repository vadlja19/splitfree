import {useState} from 'react';

/** Copies the current URL (which contains the whole group) to the clipboard. */
export function ShareBar() {
	const [copied, setCopied] = useState(false);

	const share = async () => {
		const url = location.href;
		try {
			await navigator.clipboard.writeText(url);
		} catch {
			// Clipboard can be blocked (insecure context, permissions): fall back to a prompt.
			window.prompt('Copy this link', url);
		}
		setCopied(true);
		setTimeout(() => setCopied(false), 2200);
	};

	return (
		<div className="sharebar">
			<button className="primary share" onClick={share} data-testid="share">
				{copied ? '✓ Link copied' : 'Copy share link'}
			</button>
		</div>
	);
}
