import {createContext, useContext} from 'react';
import type {Country, Lang} from './countries';
import {formatMoney} from './money';
import {translate, type Key} from './i18n';

/** Per-device preferences (not part of the shared link). */
const KEY = 'splitfree.prefs.v1';
export type Prefs = {country: string; lang: Lang};

export function loadPrefs(): Prefs | null {
	try {
		const raw = localStorage.getItem(KEY);
		const p = raw ? (JSON.parse(raw) as Prefs) : null;
		return p && typeof p.country === 'string' && (p.lang === 'en' || p.lang === 'hr') ? p : null;
	} catch {
		return null;
	}
}

export function savePrefs(p: Prefs) {
	try {
		localStorage.setItem(KEY, JSON.stringify(p));
	} catch {
		// Private mode or storage disabled: preferences just won't persist.
	}
}

export type AppCtx = {
	lang: Lang;
	country: Country;
	locale: string;
	base: string;
	t: (key: Key, vars?: Record<string, string | number>) => string;
	fmt: (minor: number, currency?: string) => string;
};

/** Formatting locale: Croatian UI uses hr-HR, English UI uses the country's locale. */
export function makeCtx(lang: Lang, country: Country, base: string): AppCtx {
	const locale = lang === 'hr' ? 'hr-HR' : country.lang === 'en' ? country.locale : 'en-IE';
	return {
		lang,
		country,
		locale,
		base,
		t: (key, vars) => translate(lang, key, vars),
		fmt: (minor, currency = base) => formatMoney(minor, currency, locale),
	};
}

export const Ctx = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
	const c = useContext(Ctx);
	if (!c) throw new Error('useApp outside provider');
	return c;
}
