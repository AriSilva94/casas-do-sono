import assert from 'node:assert/strict';
import { test } from 'node:test';
import { consultUrl } from './consult.ts';
import { addDays, expandPeriods, expandWeekdays, nightsBetween, stayFree } from './dates.ts';

test('addDays crosses month and year boundaries', () => {
	assert.equal(addDays('2026-12-31', 1), '2027-01-01');
	assert.equal(addDays('2026-03-01', -1), '2026-02-28');
});

test('nightsBetween counts nights, not days', () => {
	assert.equal(nightsBetween('2026-11-14', '2026-11-17'), 3);
});

test('stayFree refuses a booked night and a booked checkout day', () => {
	const booked = new Set(['2026-11-17']);
	assert.equal(stayFree(booked, '2026-11-14', '2026-11-16'), true);
	assert.equal(stayFree(booked, '2026-11-14', '2026-11-17'), false);
	assert.equal(stayFree(booked, '2026-11-14', '2026-11-18'), false);
});

test('expandPeriods blocks nights slept and leaves the checkout day free', () => {
	assert.deepEqual(expandPeriods([{ from: '2026-12-30', to: '2027-01-02' }]), ['2026-12-30', '2026-12-31', '2027-01-01']);
});

test('expandPeriods merges overlaps and skips incomplete or inverted periods', () => {
	const periods = [
		{ from: '2026-11-20', to: '2026-11-22' },
		{ from: '2026-11-21', to: '2026-11-23' },
		{ from: '2026-11-25', to: '' },
		{ from: '2026-11-28', to: '2026-11-27' },
	];
	assert.deepEqual(expandPeriods(periods), ['2026-11-20', '2026-11-21', '2026-11-22']);
});

test('expandWeekdays lists every matching weekday in the window', () => {
	assert.deepEqual(expandWeekdays(['2', 0], '2026-11-15', 10), ['2026-11-15', '2026-11-17', '2026-11-22', '2026-11-24']);
	assert.deepEqual(expandWeekdays([], '2026-11-15', 10), []);
});

const MESSAGE ='Olá! Gostaria de consultar disponibilidade';
const text = (url: string) => new URL(url).searchParams.get('text');

test('consultUrl includes stay and dates only when given', () => {
	assert.equal(text(consultUrl('5512981243007', MESSAGE)), 'Olá! Gostaria de consultar disponibilidade.');
	assert.equal(
		text(consultUrl('5512981243007', MESSAGE, 'Chalé Coral', '2026-11-14', '2026-11-17')),
		'Olá! Gostaria de consultar disponibilidade para Chalé Coral de 14/11/2026 a 17/11/2026.',
	);
	assert.equal(
		text(consultUrl('5512981243007', MESSAGE, 'Chalé Coral', '2026-11-14', null)),
		'Olá! Gostaria de consultar disponibilidade para Chalé Coral.',
	);
});

test('consultUrl does not double the period when the editor typed one', () => {
	assert.equal(text(consultUrl('5512981243007', 'Quero reservar. ', 'Chalé Coral')), 'Quero reservar para Chalé Coral.');
});

test('consultUrl strips formatting from the WhatsApp number', () => {
	assert.equal(new URL(consultUrl('+55 (12) 98124-3007', MESSAGE)).pathname, '/5512981243007');
});
