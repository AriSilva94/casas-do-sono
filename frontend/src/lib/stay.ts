import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { Home, Stay } from './directus.ts';

export interface Feature {
	icon: string | null;
	text: string;
}

export const normalizeFeatures = (items: (string | Feature)[]): Feature[] =>
	items
		.map((item) => (typeof item === 'string' ? { icon: null, text: item } : { icon: item?.icon || null, text: item?.text }))
		.filter((item): item is Feature => typeof item.text === 'string' && !!item.text.trim());

const require = createRequire(import.meta.url);
const svgs = new Map<string, string>();

export function iconSvg(name: string | null) {
	if (!name || !/^[a-z0-9_]+$/.test(name)) return '';
	if (!svgs.has(name)) {
		let svg = '';
		try {
			svg = readFileSync(require.resolve(`@material-symbols/svg-300/outlined/${name}.svg`), 'utf8')
				.replace(/ width="\d+" height="\d+"/, '')
				.replace('<svg ', '<svg class="feature-icon" aria-hidden="true" fill="currentColor" ');
		} catch {}
		svgs.set(name, svg);
	}
	return svgs.get(name)!;
}

export const capacityText = (stay: Stay, home: Home) =>
	stay.capacity_label?.trim() ||
	(stay.capacity ? (home.capacity_template ?? '').replace('{n}', String(stay.capacity)) : home.capacity_empty);
