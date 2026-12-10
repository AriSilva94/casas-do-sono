import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCalendar, todayInSaoPaulo } from './calendar.js';

test('exports a reservation as an all-day event without guest data', () => {
	const ics = buildCalendar({ reservations: [{ id: 7, from: '2026-12-27', to: '2026-12-29' }], blockedWeekdays: [], today: '2026-12-10' });
	assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
	assert.match(ics, /\r\nEND:VCALENDAR\r\n$/);
	assert.match(ics, /UID:reservation-7@casadosono\r\n/);
	assert.match(ics, /DTSTART;VALUE=DATE:20261227\r\n/);
	assert.match(ics, /DTEND;VALUE=DATE:20261229\r\n/);
	assert.match(ics, /SUMMARY:Indisponível\r\n/);
});

test('expands blocked weekdays for 12 months, including today', () => {
	const ics = buildCalendar({ reservations: [], blockedWeekdays: ['4'], today: '2026-12-10' });
	const starts = [...ics.matchAll(/DTSTART;VALUE=DATE:(\d{8})/g)].map((m) => m[1]);
	assert.equal(starts[0], '20261210');
	assert.match(ics, /DTEND;VALUE=DATE:20261211\r\n/);
	assert.equal(starts.length, 53);
	assert.ok(starts.every((d) => d < '20271210'));
});

test('today is computed in Sao Paulo time', () => {
	assert.equal(todayInSaoPaulo(new Date('2026-12-11T02:00:00Z')), '2026-12-10');
});
