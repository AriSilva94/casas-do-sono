const HOST = /^(www\.)?airbnb\.[a-z]{2,3}(\.[a-z]{2})?$/;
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

export function listingId(url) {
	let parsed;
	try {
		parsed = new URL(url);
	} catch {
		return null;
	}
	if (parsed.protocol !== 'https:' || !HOST.test(parsed.hostname)) return null;
	return parsed.pathname.match(PATH)?.[1] ?? null;
}

export function hostCalendarUrl(id) {
	return `https://www.airbnb.com.br/multicalendar/${id}`;
}

export async function fetchCalendar(url, timeoutMs) {
	const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
	if (!response.ok) throw new Error(`Airbnb respondeu ${response.status}.`);
	return parseCalendar(await response.text());
}
