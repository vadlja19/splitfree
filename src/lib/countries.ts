/**
 * Country picker data. The country sets the app language, the default currency
 * for new groups and how numbers are formatted.
 *
 * No VAT/tax maths on purpose: receipt and shop totals already include tax
 * (EU law requires consumer prices to include VAT, and US sales tax is added
 * at the till), so adding it again would double-count.
 */
export type Lang = 'en' | 'hr';
export type Country = {code: string; en: string; hr: string; currency: string; locale: string; lang: Lang; flag: string};

const flag = (cc: string) => String.fromCodePoint(...[...cc].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));

const C = (code: string, en: string, hr: string, currency: string, locale: string, lang: Lang = 'en'): Country => ({
	code,
	en,
	hr,
	currency,
	locale,
	lang,
	flag: flag(code),
});

export const COUNTRIES: Country[] = [
	C('HR', 'Croatia', 'Hrvatska', 'EUR', 'hr-HR', 'hr'),
	C('BA', 'Bosnia and Herzegovina', 'Bosna i Hercegovina', 'BAM', 'bs-BA', 'hr'),
	C('RS', 'Serbia', 'Srbija', 'RSD', 'sr-Latn-RS', 'hr'),
	C('ME', 'Montenegro', 'Crna Gora', 'EUR', 'sr-Latn-ME', 'hr'),
	C('SI', 'Slovenia', 'Slovenija', 'EUR', 'sl-SI'),
	C('AT', 'Austria', 'Austrija', 'EUR', 'de-AT'),
	C('DE', 'Germany', 'Njemačka', 'EUR', 'de-DE'),
	C('IT', 'Italy', 'Italija', 'EUR', 'it-IT'),
	C('HU', 'Hungary', 'Mađarska', 'HUF', 'hu-HU'),
	C('CZ', 'Czechia', 'Češka', 'CZK', 'cs-CZ'),
	C('SK', 'Slovakia', 'Slovačka', 'EUR', 'sk-SK'),
	C('PL', 'Poland', 'Poljska', 'PLN', 'pl-PL'),
	C('RO', 'Romania', 'Rumunjska', 'RON', 'ro-RO'),
	C('BG', 'Bulgaria', 'Bugarska', 'EUR', 'bg-BG'),
	C('GR', 'Greece', 'Grčka', 'EUR', 'el-GR'),
	C('MK', 'North Macedonia', 'Sjeverna Makedonija', 'MKD', 'mk-MK'),
	C('AL', 'Albania', 'Albanija', 'ALL', 'sq-AL'),
	C('FR', 'France', 'Francuska', 'EUR', 'fr-FR'),
	C('ES', 'Spain', 'Španjolska', 'EUR', 'es-ES'),
	C('PT', 'Portugal', 'Portugal', 'EUR', 'pt-PT'),
	C('NL', 'Netherlands', 'Nizozemska', 'EUR', 'nl-NL'),
	C('BE', 'Belgium', 'Belgija', 'EUR', 'nl-BE'),
	C('IE', 'Ireland', 'Irska', 'EUR', 'en-IE'),
	C('GB', 'United Kingdom', 'Ujedinjeno Kraljevstvo', 'GBP', 'en-GB'),
	C('CH', 'Switzerland', 'Švicarska', 'CHF', 'de-CH'),
	C('SE', 'Sweden', 'Švedska', 'SEK', 'sv-SE'),
	C('NO', 'Norway', 'Norveška', 'NOK', 'nb-NO'),
	C('DK', 'Denmark', 'Danska', 'DKK', 'da-DK'),
	C('FI', 'Finland', 'Finska', 'EUR', 'fi-FI'),
	C('TR', 'Türkiye', 'Turska', 'TRY', 'tr-TR'),
	C('US', 'United States', 'Sjedinjene Američke Države', 'USD', 'en-US'),
	C('CA', 'Canada', 'Kanada', 'CAD', 'en-CA'),
	C('AU', 'Australia', 'Australija', 'AUD', 'en-AU'),
	C('OTHER', 'Other', 'Ostalo', 'EUR', 'en-IE'),
].map((c) => (c.code === 'OTHER' ? {...c, flag: '🌍'} : c));

export const countryByCode = (code: string | null | undefined) => COUNTRIES.find((c) => c.code === code) ?? null;

/** Best guess from the browser, used to pre-select the picker (the user still confirms). */
export function guessCountry(): Country {
	const langs = typeof navigator !== 'undefined' ? navigator.languages ?? [navigator.language] : [];
	for (const l of langs) {
		const region = l.split('-')[1]?.toUpperCase();
		const hit = region && countryByCode(region);
		if (hit) return hit;
		if (l.toLowerCase().startsWith('hr')) return countryByCode('HR')!;
	}
	return countryByCode('OTHER')!;
}
