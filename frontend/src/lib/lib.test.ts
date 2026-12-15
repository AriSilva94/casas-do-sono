import assert from 'node:assert/strict';
import { test } from 'node:test';
import { consultUrl } from './consult.ts';
import type { Home, Stay } from './directus.ts';
import { capacityText, iconSvg, normalizeFeatures } from './stay.ts';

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

test('normalizeFeatures accepts old strings and new objects, dropping empty text', () => {
	assert.deepEqual(normalizeFeatures(['Wi-Fi', { icon: 'bed', text: 'Cama' }, { icon: 'tv', text: '' }, '']), [
		{ icon: null, text: 'Wi-Fi' },
		{ icon: 'bed', text: 'Cama' },
	]);
});

test('iconSvg inlines a known icon and refuses missing or unsafe names', () => {
	const svg = iconSvg('wifi');
	assert.ok(svg.startsWith('<svg'));
	assert.ok(svg.includes('aria-hidden="true"'));
	assert.ok(!svg.includes('width="48"'));
	assert.equal(iconSvg(null), '');
	assert.equal(iconSvg('not_an_icon_xyz'), '');
	assert.equal(iconSvg('../package'), '');
});

test('capacityText shows the stay capacity or the empty text', () => {
	const home = { capacity_empty: 'Consulte' } as Home;
	assert.equal(capacityText({ capacity_label: 'Ideal para 2 ou 3 pessoas' } as Stay, home), 'Ideal para 2 ou 3 pessoas');
	assert.equal(capacityText({ capacity_label: '  ' } as Stay, home), 'Consulte');
	assert.equal(capacityText({ capacity_label: null } as Stay, home), 'Consulte');
});

test('normalizeFeatures skips malformed items instead of throwing', () => {
	assert.deepEqual(normalizeFeatures([null, { icon: 'bed', text: 5 }, { icon: 'tv', text: 'TV' }] as never), [
		{ icon: 'tv', text: 'TV' },
	]);
});
