import {useEffect, useState} from 'react';
import type {Lang} from './countries';

declare const __APP_VERSION__: string;
export const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';

export type Release = {version: string; notes?: Partial<Record<Lang, string>>};

/** True when the published version differs from the running one (ids are opaque, so any change counts). */
export const isNewer = (published: string | undefined, running: string) => Boolean(published) && published !== running && running !== 'dev';

const CHECK_EVERY_MS = 30 * 60 * 1000;

/**
 * Watches /version.json and returns the newer release once one is live.
 * Checks shortly after start, whenever the app comes back to the foreground,
 * and every 30 minutes. Offline or failed checks are ignored silently.
 */
export function useUpdateAvailable(): Release | null {
	const [release, setRelease] = useState<Release | null>(null);

	useEffect(() => {
		let stopped = false;
		const check = async () => {
			if (stopped || document.visibilityState !== 'visible' || !navigator.onLine) return;
			try {
				const res = await fetch(`/version.json?t=${Date.now()}`, {cache: 'no-store'});
				if (!res.ok) return;
				const data = (await res.json()) as Release;
				if (!stopped && isNewer(data.version, APP_VERSION)) setRelease(data);
			} catch {
				// Offline or blocked: try again next time.
			}
		};
		const first = setTimeout(check, 4000);
		const timer = setInterval(check, CHECK_EVERY_MS);
		document.addEventListener('visibilitychange', check);
		window.addEventListener('online', check);
		return () => {
			stopped = true;
			clearTimeout(first);
			clearInterval(timer);
			document.removeEventListener('visibilitychange', check);
			window.removeEventListener('online', check);
		};
	}, []);

	return release;
}
