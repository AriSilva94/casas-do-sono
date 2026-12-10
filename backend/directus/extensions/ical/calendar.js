const DAY_MS = 864e5;

export function todayInSaoPaulo(now = new Date()) {
	return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now);
}

export function buildCalendar({ reservations, blockedWeekdays, today }) {
	const events = reservations.map((reservation) => event(`reservation-${reservation.id}`, reservation.from, reservation.to));
	const start = Date.parse(today);
	for (let offset = 0; offset < 365; offset++) {
		const date = new Date(start + offset * DAY_MS);
		if (!blockedWeekdays.includes(String(date.getUTCDay()))) continue;
		const from = date.toISOString().slice(0, 10);
		const to = new Date(start + (offset + 1) * DAY_MS).toISOString().slice(0, 10);
		events.push(event(`weekday-${compact(from)}`, from, to));
	}
	return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//casadosono//ical//PT', ...events.flat(), 'END:VCALENDAR', ''].join('\r\n');
}

function event(uid, from, to) {
	return [
		'BEGIN:VEVENT',
		`UID:${uid}@casadosono`,
		`DTSTAMP:${compact(new Date().toISOString().slice(0, 10))}T000000Z`,
		`DTSTART;VALUE=DATE:${compact(from)}`,
		`DTEND;VALUE=DATE:${compact(to)}`,
		'SUMMARY:Indisponível',
		'END:VEVENT',
	];
}

function compact(date) {
	return date.replaceAll('-', '');
}
