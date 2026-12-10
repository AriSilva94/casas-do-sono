import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listingId, parseCalendar } from './airbnb.js';

const feed = [
	'BEGIN:VCALENDAR', 'VERSION:2.0',
	'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20261227', 'DTEND;VALUE=DATE:20261229', 'UID:abc@airbnb.com', 'SUMMARY:Reserved',
	'DESCRIPTION:Reservation URL: https://www.airbnb.com/hosting/reservations/details/HMX\\nPhone Num',
	' ber (Last 4 Digits): 1234', 'END:VEVENT',
	'BEGIN:VEVENT', 'DTSTART:20270105T140000Z', 'DTEND:20270107T110000Z', 'UID:def@airbnb.com', 'SUMMARY:Airbnb (Not available)', 'END:VEVENT',
	'END:VCALENDAR', '',
].join('\r\n');

test('parses all-day and timed events, unfolding and unescaping', () => {
	assert.deepEqual(parseCalendar(feed), [
		{ uid: 'abc@airbnb.com', start: '2026-12-27', end: '2026-12-29', summary: 'Reserved',
			description: 'Reservation URL: https://www.airbnb.com/hosting/reservations/details/HMX\nPhone Number (Last 4 Digits): 1234' },
		{ uid: 'def@airbnb.com', start: '2027-01-05', end: '2027-01-07', summary: 'Airbnb (Not available)', description: '' },
	]);
});

test('an empty calendar has no events', () => {
	assert.deepEqual(parseCalendar('BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n'), []);
});

test('a non-calendar response is an error, not an empty calendar', () => {
	assert.throws(() => parseCalendar('<html>login</html>'), /não é um calendário/);
});

test('accepts only airbnb ical export links', () => {
	assert.equal(listingId('https://www.airbnb.com.br/calendar/ical/12345.ics?s=abc'), '12345');
	assert.equal(listingId('https://airbnb.com/calendar/ical/9.ics'), '9');
	assert.equal(listingId('http://www.airbnb.com/calendar/ical/9.ics'), null);
	assert.equal(listingId('https://airbnb.com.evil.io/calendar/ical/9.ics'), null);
	assert.equal(listingId('https://www.airbnb.com/rooms/9'), null);
	assert.equal(listingId('não é url'), null);
});

test('rejects lookalike hosts, ports and credentials', () => {
	assert.equal(listingId('https://airbnb.xyz/calendar/ical/9.ics'), null);
	assert.equal(listingId('https://airbnb.com:6379/calendar/ical/9.ics'), null);
	assert.equal(listingId('https://user:pw@airbnb.com/calendar/ical/9.ics'), null);
});
