import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findClash, planSync } from './plan.js';

const reserved = (uid, start, end, description = '') => ({ uid, start, end, summary: 'Reserved', description });
const imported = (id, uid, check_in, check_out, status = 'confirmed') => ({ id, status, check_in, check_out, source: 'airbnb', external_uid: uid });
const direct = (id, check_in, check_out) => ({ id, status: 'confirmed', check_in, check_out, source: 'direct', external_uid: null });
const base = { today: '2026-12-10', firstSync: false };
const empty = { create: [], update: [], adopt: [], cancel: [] };

test('creates new reservations and ignores blocks and past events', () => {
	const events = [
		reserved('a', '2026-12-27', '2026-12-29', 'url'),
		{ uid: 'b', start: '2026-12-20', end: '2026-12-22', summary: 'Airbnb (Not available)', description: '' },
		reserved('c', '2026-12-01', '2026-12-09'),
		reserved('d', '2026-12-08', '2026-12-10'),
	];
	assert.deepEqual(planSync({ ...base, events, reservations: [] }), {
		...empty,
		create: [
			{ external_uid: 'a', check_in: '2026-12-27', check_out: '2026-12-29', notes: 'url' },
			{ external_uid: 'd', check_in: '2026-12-08', check_out: '2026-12-10', notes: '' },
		],
	});
});

test('unchanged imported reservation produces nothing', () => {
	const plan = planSync({ ...base, events: [reserved('a', '2026-12-27', '2026-12-29')], reservations: [imported(5, 'a', '2026-12-27', '2026-12-29')] });
	assert.deepEqual(plan, empty);
});

test('date change or reappearance updates only dates and status', () => {
	const plan = planSync({ ...base, events: [reserved('a', '2026-12-28', '2026-12-30')], reservations: [imported(5, 'a', '2026-12-27', '2026-12-29', 'cancelled')] });
	assert.deepEqual(plan.update, [{ id: 5, check_in: '2026-12-28', check_out: '2026-12-30', status: 'confirmed' }]);
});

test('cancels only future imported reservations that disappeared', () => {
	const reservations = [imported(5, 'gone', '2026-12-27', '2026-12-29'), imported(6, 'old', '2026-12-01', '2026-12-09'), imported(7, 'today', '2026-12-08', '2026-12-10')];
	assert.deepEqual(planSync({ ...base, events: [], reservations }).cancel, [5, 7]);
});

test('first sync adopts direct reservations with the exact same dates', () => {
	const events = [reserved('a', '2026-12-27', '2026-12-29'), reserved('b', '2027-01-02', '2027-01-04')];
	const reservations = [direct(5, '2026-12-27', '2026-12-29'), direct(6, '2027-01-02', '2027-01-05')];
	const plan = planSync({ ...base, firstSync: true, events, reservations });
	assert.deepEqual(plan.adopt, [{ id: 5, external_uid: 'a' }]);
	assert.deepEqual(plan.create.map((r) => r.external_uid), ['b']);
	assert.deepEqual(planSync({ ...base, events, reservations }).adopt, []);
});

test('findClash sees only reservations overlapping the range', () => {
	const events = [reserved('a', '2026-12-27', '2026-12-29'), { uid: 'b', start: '2026-12-20', end: '2026-12-22', summary: 'Airbnb (Not available)', description: '' }];
	assert.equal(findClash(events, '2026-12-28', '2026-12-31')?.uid, 'a');
	assert.equal(findClash(events, '2026-12-29', '2026-12-31'), undefined);
	assert.equal(findClash(events, '2026-12-20', '2026-12-22'), undefined);
});

test('keeps reservations whose event is malformed but present', () => {
	const events = [{ uid: 'a', start: '', end: '', summary: 'Reserved', description: '' }];
	assert.deepEqual(planSync({ ...base, events, reservations: [imported(5, 'a', '2026-12-27', '2026-12-29')] }), empty);
});

test('ignores malformed events', () => {
	const events = [reserved('', '2026-12-27', '2026-12-29'), reserved('x', '2026-12-27', '')];
	assert.deepEqual(planSync({ ...base, events, reservations: [] }), empty);
	assert.equal(findClash(events, '2026-12-01', '2027-01-01'), undefined);
});
