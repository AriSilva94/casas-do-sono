import assert from 'node:assert/strict';
import { test } from 'node:test';
import { consultUrl } from './consult.ts';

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
