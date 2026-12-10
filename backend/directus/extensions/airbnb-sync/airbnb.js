const HOSTS = ['airbnb.com', 'www.airbnb.com', 'airbnb.com.br', 'www.airbnb.com.br'];
const MAX_REDIRECTS = 3;
const PATH = /^\/calendar\/ical\/(\d+)\.ics$/;

export function todayInSaoPaulo(now = new Date()) {
	return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now);
}

function toDate(value) {
	const digits = value.slice(0, 8);
	return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
}

function unescapeText(value) {
	return value.replace(/\\([nN,;\\])/g, (_, char) => (char === 'n' || char === 'N' ? '\n' : char));
}

export function parseCalendar(text) {
	if (!text.includes('BEGIN:VCALENDAR')) throw new Error('Resposta do Airbnb não é um calendário.');
	const events = [];
	let current = null;
	for (const line of text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
		if (line === 'BEGIN:VEVENT') {
			current = { uid: '', start: '', end: '', summary: '', description: '' };
			continue;
		}
		if (line === 'END:VEVENT') {
			if (current) events.push(current);
			current = null;
			continue;
		}
		if (!current) continue;
		const colon = line.indexOf(':');
		if (colon < 0) continue;
		const name = line.slice(0, colon).split(';')[0].toUpperCase();
		const value = line.slice(colon + 1);
		if (name === 'UID') current.uid = value;
		else if (name === 'DTSTART') current.start = toDate(value);
		else if (name === 'DTEND') current.end = toDate(value);
		else if (name === 'SUMMARY') current.summary = unescapeText(value);
		else if (name === 'DESCRIPTION') current.description = unescapeText(value);
	}
	return events;
}

function parseAirbnbUrl(url, base) {
	let parsed;
	try {
		parsed = new URL(url, base);
	} catch {
		return null;
	}
	if (parsed.protocol !== 'https:' || !HOSTS.includes(parsed.hostname)) return null;
	if (parsed.port !== '' || parsed.username || parsed.password) return null;
	return parsed;
}

export function listingId(url) {
	return parseAirbnbUrl(url)?.pathname.match(PATH)?.[1] ?? null;
}

export function hostCalendarUrl(id) {
	return `https://www.airbnb.com.br/multicalendar/${id}`;
}

export async function fetchCalendar(url, timeoutMs) {
	let current = url;
	for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
		const response = await fetch(current, { redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) });
		if (response.status >= 300 && response.status < 400) {
			const next = parseAirbnbUrl(response.headers.get('location') ?? '', current);
			if (!next) throw new Error('Redirecionamento do Airbnb para endereço não permitido.');
			current = next.href;
			continue;
		}
		if (!response.ok) throw new Error(`Airbnb respondeu ${response.status}.`);
		return parseCalendar(await response.text());
	}
	throw new Error('Redirecionamento do Airbnb para endereço não permitido.');
}
