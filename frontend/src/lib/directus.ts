import { ASSETS_URL, DIRECTUS_URL } from 'astro:env/server';
import type { Period } from './dates.ts';

export interface ImageFile {
	id: string;
	filename_disk: string;
	width: number | null;
	height: number | null;
}

export interface Site {
	id: number;
	site_name: string;
	consult_label: string;
	whatsapp_message: string;
	nav_stays_label: string;
	nav_getting_label: string;
	footer_contact_title: string;
	footer_links_title: string;
	site_title: string;
	meta_description: string;
	location: string;
	logo_light: ImageFile | null;
	logo_dark: ImageFile | null;
	favicon: ImageFile | null;
	whatsapp: string;
	phone_display: string;
	email: string;
	instagram: string;
	footer_title: string;
	footer_about: string;
	footer_links: { label: string; url: string; icon: string }[];
}

export interface Home {
	id: number;
	stay_details_label: string;
	capacity_template: string;
	capacity_empty: string;
	detail_place: string;
	detail_capacity_label: string;
	detail_features_label: string;
	availability_title: string;
	hint_checkin: string;
	hint_checkout: string;
	legend_available: string;
	legend_unavailable: string;
	dates_label: string;
	dates_empty_text: string;
	dates_checkout_text: string;
	night_singular: string;
	night_plural: string;
	clear_label: string;
	consult_availability_label: string;
	consult_dates_label: string;
	hero_video: ImageFile | null;
	hero_title: string;
	hero_title_emphasis: string;
	hero_lead: string;
	hero_cta_label: string;
	hero_caption: string;
	intro_kicker: string;
	intro_title: string;
	intro_title_emphasis: string;
	intro_text: string;
	intro_link_label: string;
	about_eyebrow: string;
	about_title: string;
	about_text: string;
	about_image: ImageFile | null;
	about_image_alt: string;
	stays_title: string;
	stays_text: string;
	stays_link_label: string;
	availability_note: string;
	getting_title: string;
	getting_text: string;
	getting_map_label: string;
	getting_map_url: string;
	routes: { title: string; text: string }[];
	tips_eyebrow: string;
	tips_title: string;
	tips: { title: string; text: string; icon: string }[];
}

export interface Stay {
	id: number;
	name: string;
	kind: string;
	capacity: number | null;
	image: ImageFile | null;
	image_alt: string;
	summary: string;
	features: string[];
	blocked_weekdays: string[];
	blocked_periods: Period[];
}

const base = DIRECTUS_URL.replace(/\/$/, '');

const assetsBase = ASSETS_URL?.replace(/\/$/, '');

export const assetUrl = (file: ImageFile | null) =>
	file ? (assetsBase ? `${assetsBase}/${file.filename_disk}` : `${base}/assets/${file.id}`) : undefined;

type EditMode = 'popover' | 'drawer' | 'modal';

export const editAttr = (collection: string, item: number, fields?: string, mode: EditMode = 'popover') =>
	`collection:${collection};item:${item}${fields ? `;fields:${fields}` : ''};mode:${mode}`;

export const capacityText = (stay: Stay, home: Home) =>
	stay.capacity ? (home.capacity_template ?? '').replace('{n}', String(stay.capacity)) : home.capacity_empty;

async function read<T>(path: string): Promise<T> {
	const response = await fetch(base + path);
	if (!response.ok) throw new Error(`Directus respondeu ${response.status} em ${path}`);
	return (await response.json()).data;
}

const image = (...fields: string[]) =>
	fields.map((field) => `${field}.id,${field}.filename_disk,${field}.width,${field}.height`).join(',');

export async function getContent() {
	const [site, home, stays, periods] = await Promise.all([
		read<Site>(`/items/site?fields=*,${image('logo_light', 'logo_dark', 'favicon')}`),
		read<Home>(`/items/home?fields=*,${image('about_image', 'hero_video')}`),
		read<Stay[]>(`/items/stays?fields=*,${image('image')}&filter[status][_eq]=published&sort=sort`),
		read<(Period & { stay: number })[]>('/availability'),
	]);

	site.footer_links ??= [];
	home.routes ??= [];
	home.tips ??= [];
	for (const stay of stays) {
		stay.features ??= [];
		stay.blocked_weekdays ??= [];
		stay.blocked_periods = periods.filter((period) => period.stay === stay.id);
	}
	return { site, home, stays };
}
