
import { openAsBlob } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const url = (process.env.DIRECTUS_URL ?? 'http://localhost:8055').replace(/\/$/, '');
const siteUrl = (process.env.SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const token = process.env.DIRECTUS_TOKEN;
if (!token) {
	console.error('DIRECTUS_TOKEN is required (admin static token: User Directory > your user > Token).');
	process.exit(1);
}

const mediaDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'seed', 'media');

async function api(method, route, body) {
	const isForm = body instanceof FormData;
	const response = await fetch(url + route, {
		method,
		headers: { Authorization: `Bearer ${token}`, ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}) },
		body: isForm ? body : body && JSON.stringify(body),
	});
	if (!response.ok) throw new Error(`${method} ${route} -> ${response.status} ${await response.text()}`);
	return response.status === 204 ? null : (await response.json()).data;
}

const exists = async (route) =>
	(await fetch(url + route, { headers: { Authorization: `Bearer ${token}` } })).ok;


const label = (translation) => [{ language: 'pt-BR', translation }];

const field = (name, title, type, ui, meta = {}, schema = {}) => ({
	field: name,
	type,
	meta: { interface: ui, translations: label(title), ...meta },
	schema,
});
const text = (name, title, meta) => field(name, title, 'string', 'input', meta);
const longText = (name, title, meta) => field(name, title, 'text', 'input-multiline', meta);
const file = (name, title, ui = 'file-image') => field(name, title, 'uuid', ui, { special: ['file'] });
const divider = (name, title) => ({
	field: name,
	type: 'alias',
	meta: { interface: 'presentation-divider', special: ['alias', 'no-data'], options: { title } },
});
const subField = (name, title, type, ui, options) => ({
	field: name,
	name: title,
	type,
	meta: { field: name, type, interface: ui, width: 'full', options },
});
const list = (name, title, fields, template, note) =>
	field(name, title, 'json', 'list', { special: ['cast-json'], options: { fields, template }, note });
const choices = (...values) => ({ choices: values.map(([value, text]) => ({ value, text })) });
const primaryKey = {
	field: 'id',
	type: 'integer',
	meta: { hidden: true, readonly: true, interface: 'input' },
	schema: { is_primary_key: true, has_auto_increment: true },
};

const stayFeatures = {
	title: 'Itens',
	template: '{{text}}',
	fields: [
		subField('icon', 'Ícone', 'string', 'select-icon'),
		subField('text', 'Texto', 'string', 'input'),
	],
};

const guestName = 'Nome completo do hóspede';

const capacityField = {
	title: 'Capacidade',
	note: 'Ex.: até 4 pessoas. Vazio = texto de capacidade não informada (Página inicial).',
};

const staysReservations = { title: 'Reservas', note: 'Só aparece aqui no Directus.' };
const reservationsTranslation = { language: 'pt-BR', translation: 'Reservas', singular: 'Reserva', plural: 'Reservas' };

const statusDisplay = {
	display: 'labels',
	display_options: choices(['confirmed', 'Confirmada'], ['cancelled', 'Cancelada']),
};

const stayStatusDisplay = {
	display: 'labels',
	display_options: choices(['published', 'Publicada'], ['draft', 'Rascunho']),
};

const collections = [
	{
		collection: 'site',
		meta: {
			singleton: true,
			icon: 'public',
			translations: [{ language: 'pt-BR', translation: 'Site (dados gerais)' }],
			note: 'Marca, contato e rodapé',
		},
		fields: [
			primaryKey,
			divider('brand_divider', 'Marca'),
			text('site_name', 'Nome do site', { note: 'Lido por leitores de tela no lugar da logo.' }),
			text('site_title', 'Título da aba do navegador'),
			longText('meta_description', 'Descrição para buscadores'),
			text('location', 'Localização', { note: 'Ex.: Praia do Sono · Paraty, RJ' }),
			file('logo_light', 'Logo clara (sobre o vídeo)'),
			file('logo_dark', 'Logo escura (sobre fundo claro)'),
			file('favicon', 'Favicon'),
			divider('contact_divider', 'Contato'),
			text('whatsapp', 'WhatsApp (só números, com DDI)', { note: 'Ex.: 5512981243007. Usado em todos os botões Consultar.' }),
			text('phone_display', 'Telefone exibido'),
			text('email', 'E-mail'),
			text('instagram', 'Instagram (usuário, sem @)'),
			text('consult_label', 'Texto dos botões de consulta'),
			text('whatsapp_message', 'Mensagem inicial do WhatsApp', {
				note: 'O site completa sozinho com " para <hospedagem>" e " de <entrada> a <saída>".',
			}),
			divider('nav_divider', 'Menu do topo'),
			text('nav_stays_label', 'Link para hospedagens'),
			text('nav_getting_label', 'Link para como chegar'),
			divider('install_divider', 'Faixa para instalar o app'),
			text('install_text', 'Texto da faixa', { note: 'Vazio = faixa escondida.' }),
			text('install_button_label', 'Botão de instalar'),
			text('install_ios_label', 'Botão de instruções no iPhone'),
			text('install_ios_hint', 'Instruções no iPhone'),
			divider('footer_divider', 'Rodapé'),
			text('footer_contact_title', 'Título da coluna de contato'),
			text('footer_links_title', 'Título da coluna de links'),
			text('footer_title', 'Título do texto do rodapé'),
			longText('footer_about', 'Texto do rodapé'),
			list(
				'footer_links',
				'Links recomendados',
				[
					subField('label', 'Nome', 'string', 'input'),
					subField('url', 'Endereço (URL)', 'string', 'input'),
					subField('icon', 'Ícone', 'string', 'select-dropdown', choices(['wind', 'Vento'], ['weather', 'Clima'])),
				],
				'{{label}}',
			),
		],
	},
	{
		collection: 'home',
		meta: {
			singleton: true,
			icon: 'home',
			translations: [{ language: 'pt-BR', translation: 'Página inicial' }],
			note: 'Textos, vídeo e imagens da página inicial',
		},
		fields: [
			primaryKey,
			divider('hero_divider', 'Abertura (vídeo)'),
			file('hero_video', 'Vídeo', 'file'),
			text('hero_title', 'Título, primeira linha'),
			text('hero_title_emphasis', 'Título, segunda linha (itálico)'),
			longText('hero_lead', 'Frase de apoio'),
			text('hero_cta_label', 'Texto do botão'),
			text('hero_caption', 'Legenda do vídeo'),
			divider('intro_divider', 'A praia (texto ao lado do vídeo)'),
			text('intro_kicker', 'Rótulo'),
			text('intro_title', 'Título'),
			text('intro_title_emphasis', 'Título, parte em itálico'),
			longText('intro_text', 'Texto'),
			text('intro_link_label', 'Texto do link'),
			divider('about_divider', 'Sobre nós'),
			text('about_eyebrow', 'Rótulo'),
			text('about_title', 'Título'),
			longText('about_text', 'Texto'),
			file('about_image', 'Foto da esquerda'),
			text('about_image_alt', 'Descrição da foto da esquerda (acessibilidade)'),
			file('about_image_2', 'Foto da direita'),
			text('about_image_2_alt', 'Descrição da foto da direita (acessibilidade)'),
			divider('stays_divider', 'Hospedagens (cabeçalho da seção)'),
			text('stays_title', 'Título'),
			longText('stays_text', 'Texto'),
			text('stays_link_label', 'Texto do link'),
			text('stay_details_label', 'Texto do botão de detalhes'),
			text('capacity_empty', 'Texto quando a capacidade não foi informada'),
			divider('detail_divider', 'Detalhe da hospedagem'),
			text('detail_place', 'Local exibido ao lado do tipo'),
			text('detail_capacity_label', 'Rótulo da capacidade'),
			text('detail_features_label', 'Rótulo dos destaques'),
			text('consult_availability_label', 'Texto do botão de consulta'),
			divider('getting_divider', 'Como chegar'),
			text('getting_title', 'Título'),
			longText('getting_text', 'Texto'),
			text('getting_map_label', 'Texto do link do mapa'),
			text('getting_map_url', 'Endereço (URL) do mapa'),
			list(
				'routes',
				'Formas de chegar',
				[subField('title', 'Título', 'string', 'input'), subField('text', 'Texto', 'text', 'input-multiline')],
				'{{title}}',
			),
			divider('tips_divider', 'Dicas'),
			text('tips_eyebrow', 'Rótulo'),
			text('tips_title', 'Título'),
			list(
				'tips',
				'Dicas',
				[
					subField('title', 'Título', 'string', 'input'),
					subField('text', 'Texto', 'text', 'input-multiline'),
					subField(
						'icon',
						'Ícone',
						'string',
						'select-dropdown',
						choices(['anchor', 'Âncora'], ['boat', 'Barco'], ['bag', 'Sacola'], ['leaf', 'Folha'], ['wifi', 'Wi-Fi']),
					),
				],
				'{{title}}',
			),
			divider('food_divider', 'Onde comer'),
			text('food_title', 'Título'),
			longText('food_text', 'Texto'),
			file('food_image', 'Foto'),
			text('food_image_alt', 'Descrição da foto (acessibilidade)'),
			divider('tours_divider', 'Passeios de barco'),
			text('tours_title', 'Título'),
			longText('tours_text', 'Texto'),
			field('tours_places', 'Lugares', 'json', 'tags', { special: ['cast-json'], note: 'Digite cada lugar e aperte Enter.' }),
			file('tours_image', 'Foto'),
			text('tours_image_alt', 'Descrição da foto (acessibilidade)'),
		],
	},
	{
		collection: 'stays',
		meta: {
			icon: 'cottage',
			sort_field: 'sort',
			archive_field: 'status',
			archive_value: 'draft',
			unarchive_value: 'published',
			display_template: '{{name}}',
			translations: [{ language: 'pt-BR', translation: 'Hospedagens', singular: 'Hospedagem', plural: 'Hospedagens' }],
		},
		fields: [
			primaryKey,
			field(
				'status',
				'Situação',
				'string',
				'select-dropdown',
				{
					width: 'half',
					options: choices(['published', 'Publicada'], ['draft', 'Rascunho (não aparece no site)']),
					...stayStatusDisplay,
				},
				{ default_value: 'published', is_nullable: false },
			),
			field('sort', 'Ordem', 'integer', 'input', { hidden: true }),
			text('name', 'Nome', { required: true, width: 'half' }),
			field('kind', 'Tipo', 'string', 'select-dropdown', {
				width: 'half',
				options: { ...choices(['Chalé', 'Chalé'], ['Casa', 'Casa']), allowOther: true },
			}),
			text('capacity_label', capacityField.title, { width: 'half', note: capacityField.note }),
			field('image', 'Foto', 'uuid', 'file-image', { special: ['file'], display: 'image' }),
			text('image_alt', 'Descrição da foto (acessibilidade)'),
			longText('summary', 'Resumo'),
			list('features', stayFeatures.title, stayFeatures.fields, stayFeatures.template),
			{
				field: 'reservations',
				type: 'alias',
				meta: {
					interface: 'list-o2m',
					special: ['o2m'],
					translations: label(staysReservations.title),
					options: { template: '{{check_in}} → {{check_out}} · {{guest_name}}', enableSelect: false },
					note: staysReservations.note,
				},
			},
		],
	},
	{
		collection: 'reservations',
		meta: {
			icon: 'event_available',
			archive_field: 'status',
			archive_value: 'cancelled',
			unarchive_value: 'confirmed',
			display_template: '{{stay.name}} · {{guest_name}}',
			translations: [
				reservationsTranslation,
			],
			note: 'Quem ficou em cada hospedagem e quando. Nunca aparece no site.',
		},
		fields: [
			primaryKey,
			field('stay', 'Hospedagem', 'integer', 'select-dropdown-m2o', {
				special: ['m2o'],
				required: true,
				width: 'half',
				options: { template: '{{name}}' },
				display: 'related-values',
				display_options: { template: '{{name}}' },
			}),
			field('stay_image', 'Foto da hospedagem', 'uuid', 'file-image', {
				special: ['file'],
				readonly: true,
				width: 'half',
				display: 'image',
				note: 'Vem da hospedagem automaticamente.',
			}),
			field(
				'status',
				'Situação',
				'string',
				'select-dropdown',
				{
					width: 'half',
					options: choices(['confirmed', 'Confirmada'], ['cancelled', 'Cancelada (libera as datas)']),
					...statusDisplay,
				},
				{ default_value: 'confirmed', is_nullable: false },
			),
			field('check_in', 'Entrada', 'date', 'datetime', { required: true, width: 'half' }),
			field('check_out', 'Saída', 'date', 'datetime', {
				required: true,
				width: 'half',
				note: 'O dia de saída fica livre para uma nova entrada.',
			}),
			text('guest_name', guestName, { width: 'half', required: true }),
			text('guest_phone', 'Telefone', { width: 'half' }),
			field('guests', 'Pessoas', 'integer', 'input', { width: 'half' }),
			field('amount', 'Valor (R$)', 'decimal', 'input', { width: 'half' }, { numeric_precision: 10, numeric_scale: 2 }),
			longText('notes', 'Observações'),
		],
	},
];

const created = {};

for (const definition of collections) {
	const { collection } = definition;
	const fields = definition.fields.map((item, index) => ({ ...item, meta: { ...item.meta, sort: index + 1 } }));
	let added = fields;

	if (await exists(`/collections/${collection}`)) {
		const present = new Set((await api('GET', `/fields/${collection}`)).map((item) => item.field));
		added = fields.filter((item) => !present.has(item.field));
		for (const item of added) await api('POST', `/fields/${collection}`, item);
		if (added.length) {
			await api('PATCH', `/fields/${collection}`, fields.map((item) => ({ field: item.field, meta: { sort: item.meta.sort } })));
		}
	} else {
		await api('POST', '/collections', { ...definition, schema: {}, fields });
	}

	for (const item of added.filter((item) => item.meta.special?.includes('file'))) {
		await api('POST', '/relations', {
			collection,
			field: item.field,
			related_collection: 'directus_files',
			schema: { on_delete: 'SET NULL' },
		});
	}
	created[collection] = new Set(added.map((item) => item.field));
	console.log(`collection ${collection}: ${added.length} field(s) added`);
}

if (!created.reservations.has('guest_name')) {
	await api('PATCH', '/fields/reservations/guest_name', { meta: { required: true, translations: label(guestName), note: null } });
}
if (!created.stays.has('reservations')) {
	await api('PATCH', '/fields/stays/reservations', {
		meta: { translations: label(staysReservations.title), note: staysReservations.note },
	});
}
if (!created.reservations.has('id')) {
	await api('PATCH', '/collections/reservations', { meta: { translations: [reservationsTranslation] } });
}
if (!created.stays.has('features')) {
	await api('PATCH', '/fields/stays/features', {
		meta: {
			interface: 'list',
			translations: label(stayFeatures.title),
			options: { fields: stayFeatures.fields, template: stayFeatures.template },
		},
	});
	for (const stay of await api('GET', '/items/stays?fields=id,features&limit=-1')) {
		if (!(stay.features ?? []).some((item) => typeof item === 'string')) continue;
		const features = stay.features.map((item) => (typeof item === 'string' ? { icon: null, text: item } : item));
		await api('PATCH', `/items/stays/${stay.id}`, { features });
	}
}
if (!created.reservations.has('status')) await api('PATCH', '/fields/reservations/status', { meta: statusDisplay });
if (!created.stays.has('status')) await api('PATCH', '/fields/stays/status', { meta: stayStatusDisplay });
if (!created.stays.has('image')) await api('PATCH', '/fields/stays/image', { meta: { display: 'image' } });
const tipsField = collections.find((item) => item.collection === 'home').fields.find((item) => item.field === 'tips');
if (!created.home.has('tips')) await api('PATCH', '/fields/home/tips', { meta: { options: tipsField.meta.options } });

if (!created.stays.has('capacity_label')) {
	await api('PATCH', '/fields/stays/capacity_label', {
		meta: { translations: label(capacityField.title), note: capacityField.note },
	});
}
if (await exists('/fields/stays/capacity')) {
	const { capacity_template: template } = await api('GET', '/items/home?fields=capacity_template');
	for (const stay of await api('GET', '/items/stays?fields=id,capacity,capacity_label&limit=-1')) {
		if (!stay.capacity || stay.capacity_label?.trim()) continue;
		await api('PATCH', `/items/stays/${stay.id}`, { capacity_label: (template || 'até {n} pessoas').replace('{n}', stay.capacity) });
	}
	console.log('stays.capacity: copied into the capacity text');
}

const unusedFields = [
	'home/back_label',
	'home/legend_selected',
	...[
		'calendar_divider',
		'availability_title',
		'hint_checkin',
		'hint_checkout',
		'legend_available',
		'legend_unavailable',
		'availability_note',
		'dates_label',
		'dates_empty_text',
		'dates_checkout_text',
		'night_singular',
		'night_plural',
		'clear_label',
		'consult_dates_label',
	].map((name) => `home/${name}`),
	'home/capacity_template',
	'stays/capacity',
	'stays/availability_divider',
	'stays/blocked_weekdays',
	'stays/blocked_periods',
];
for (const route of unusedFields.map((path) => `/fields/${path}`)) {
	if (!(await exists(route))) continue;
	await api('DELETE', route);
	console.log(`${route}: removed`);
}

if (created.reservations.has('stay')) {
	await api('POST', '/relations', {
		collection: 'reservations',
		field: 'stay',
		related_collection: 'stays',
		meta: { one_field: 'reservations' },
		schema: { on_delete: 'SET NULL' },
	});

}

if (created.reservations.has('stay_image')) {
	for (const stay of await api('GET', '/items/stays?fields=id,image&limit=-1')) {
		await api('PATCH', '/items/reservations', {
			query: { filter: { stay: { _eq: stay.id } }, limit: -1 },
			data: { stay_image: stay.image },
		});
	}
	console.log('reservations.stay_image: filled from stays');
}

const globalPresets = 'filter[collection][_eq]=reservations&filter[user][_null]=true&filter[role][_null]=true';
const reservationsTable = {
	collection: 'reservations',
	layout: 'tabular',
	layout_query: {
		tabular: { fields: ['guest_name', 'stay', 'check_in', 'check_out', 'guests', 'status'], sort: ['check_in'], limit: 50 },
	},
};
const [defaultPreset] = await api('GET', `/presets?${globalPresets}&filter[bookmark][_null]=true&fields=id,layout`);
if (!defaultPreset) await api('POST', '/presets', reservationsTable);
else if (defaultPreset.layout === 'calendar') {
	await api('PATCH', `/presets/${defaultPreset.id}`, reservationsTable);
	const personal = await api(
		'GET',
		'/presets?filter[collection][_eq]=reservations&filter[user][_nnull]=true&filter[bookmark][_null]=true&filter[layout][_eq]=calendar&fields=id',
	);
	if (personal.length) await api('DELETE', '/presets', personal.map((preset) => preset.id));
}
console.log('reservations: table is the default view');

const staysGlobal = 'filter[collection][_eq]=stays&filter[user][_null]=true&filter[role][_null]=true&filter[bookmark][_null]=true';
if (!(await api('GET', `/presets?${staysGlobal}&fields=id`)).length) {
	await api('POST', '/presets', {
		collection: 'stays',
		layout: 'tabular',
		layout_query: { tabular: { fields: ['image', 'name', 'kind', 'status'], sort: ['sort'], limit: 50 } },
	});
	console.log('stays: table sorted by the site order is the default view');
}

const cardsBookmark = 'Cartões';
if (!(await api('GET', `/presets?${globalPresets}&filter[bookmark][_eq]=${encodeURIComponent(cardsBookmark)}&fields=id`)).length) {
	await api('POST', '/presets', {
		collection: 'reservations',
		bookmark: cardsBookmark,
		icon: 'grid_view',
		layout: 'cards',
		layout_query: { cards: { sort: ['check_in'], limit: 50 } },
		layout_options: {
			cards: {
				icon: 'event_available',
				imageSource: 'stay_image',
				imageFit: 'crop',
				title: '{{guest_name}}',
				subtitle: '{{stay.name}} · {{check_in}} → {{check_out}}',
				size: 4,
			},
		},
	});
	console.log(`reservations: "${cardsBookmark}" bookmark created`);
}


const [publicAccess] = await api('GET', '/access?filter[role][_null]=true&filter[user][_null]=true&fields=policy');
if (!publicAccess) throw new Error('Public policy not found.');

for (const collection of ['site', 'home', 'stays', 'directus_files']) {
	const query = `filter[policy][_eq]=${publicAccess.policy}&filter[collection][_eq]=${collection}&filter[action][_eq]=read`;
	if ((await api('GET', `/permissions?${query}`)).length) continue;
	await api('POST', '/permissions', {
		policy: publicAccess.policy,
		collection,
		action: 'read',
		fields: ['*'],
	});
	console.log(`public read: ${collection}`);
}


const OWNER = 'Owner';
let [ownerPolicy] = await api('GET', `/policies?filter[name][_eq]=${OWNER}&fields=id`);
if (!ownerPolicy) {
	const description = 'Edita o conteúdo do site pelo Editor Visual. Sem acesso a configurações.';
	ownerPolicy = await api('POST', '/policies', {
		name: OWNER,
		icon: 'cottage',
		description,
		admin_access: false,
		app_access: true,
	});
	const role = await api('POST', '/roles', { name: OWNER, icon: 'cottage', description });
	await api('POST', '/access', { role: role.id, policy: ownerPolicy.id });
	console.log(`role "${OWNER}": created`);
}

const grants = {
	site: ['read', 'update'],
	home: ['read', 'update'],
	stays: ['create', 'read', 'update', 'delete'],
	reservations: ['create', 'read', 'update', 'delete'],
	directus_files: ['create', 'read', 'update', 'delete'],
	directus_folders: ['read'],
};
const granted = new Set(
	(await api('GET', `/permissions?filter[policy][_eq]=${ownerPolicy.id}&fields=collection,action&limit=-1`)).map(
		(permission) => `${permission.collection}:${permission.action}`,
	),
);
for (const [collection, actions] of Object.entries(grants)) {
	for (const action of actions) {
		if (granted.has(`${collection}:${action}`)) continue;
		await api('POST', '/permissions', { policy: ownerPolicy.id, collection, action, fields: ['*'] });
		console.log(`role "${OWNER}": ${action} ${collection}`);
	}
}


const moduleBar = [
	{ type: 'module', id: 'visual', enabled: true },
	{ type: 'module', id: 'content', enabled: true },
	{ type: 'module', id: 'files', enabled: true },
	{ type: 'module', id: 'users', enabled: false },
	{ type: 'module', id: 'insights', enabled: false },
	{ type: 'module', id: 'flows', enabled: false },
	{ type: 'module', id: 'deployments', enabled: false },
	{ type: 'module', id: 'settings', enabled: true, locked: true },
];

for (const collection of ['site', 'home']) await api('PATCH', `/collections/${collection}`, { meta: { hidden: true } });

const settings = await api('GET', '/settings?fields=project_name,visual_editor_urls,custom_css');

const hiddenLayouts = '.v-list-item:has([data-icon="view_week"]), .v-list-item:has([data-icon="map"]) { display: none !important; }';
const customCss = settings.custom_css ?? '';

const editorUrls = settings.visual_editor_urls ?? [];
if (!editorUrls.some((entry) => entry.url.replace(/\/$/, '') === siteUrl)) editorUrls.push({ url: siteUrl });

await api('PATCH', '/settings', {
	module_bar: moduleBar,
	visual_editor_urls: editorUrls,
	...(customCss.includes(hiddenLayouts) ? {} : { custom_css: `${customCss}
${hiddenLayouts}`.trim() }),
	...(settings.project_name === 'Directus' ? { project_name: 'Casas do Sono', default_language: 'pt-BR' } : {}),
});
console.log(`visual editor: enabled for ${siteUrl}`);


async function fill(collection, defaults) {
	const values = {};
	for (const [name, value] of Object.entries(defaults)) {
		if (created[collection].has(name)) values[name] = typeof value === 'function' ? await value() : value;
	}
	const count = Object.keys(values).length;
	if (count) await api('PATCH', `/items/${collection}`, values);
	console.log(`content ${collection}: ${count} field(s) filled`);
}

async function upload(relativePath, type, title) {
	const form = new FormData();
	form.set('title', title);
	form.set('file', await openAsBlob(path.join(mediaDir, relativePath), { type }), path.basename(relativePath));
	return (await api('POST', '/files', form)).id;
}
const image = (relativePath, title) => upload(relativePath, 'image/webp', title);

const about =
	'Somos especialistas em proporcionar experiências inesquecíveis para quem visita a Praia do Sono, um dos destinos mais paradisíacos de Paraty. Oferecemos opções de casas e chalés totalmente equipados, perfeitos para casais, famílias ou grupos de amigos que buscam relaxar e curtir a natureza. Nossa missão é garantir que você aproveite cada momento desse paraíso natural.';

await fill('site', {
	site_name: 'Casas do Sono',
	consult_label: 'Consultar',
	whatsapp_message: 'Olá! Gostaria de consultar disponibilidade',
	nav_stays_label: 'Hospedagens',
	nav_getting_label: 'Como chegar',
	install_text: 'Instale o app Casas do Sono',
	install_button_label: 'Instalar',
	install_ios_label: 'Como instalar',
	install_ios_hint: 'No Safari, toque em Compartilhar e depois em Adicionar à Tela de Início.',
	footer_contact_title: 'Contato',
	footer_links_title: 'Recomendações',
	site_title: 'Casas do Sono · Praia do Sono, Paraty',
	meta_description:
		'Casas e chalés entre a areia e a mata na Praia do Sono, em Paraty, RJ, onde só se chega a pé ou de barco.',
	location: 'Praia do Sono · Paraty, RJ',
	logo_light: () => image('logo-light.webp', 'Logo clara'),
	logo_dark: () => image('logo-dark.webp', 'Logo escura'),
	favicon: () => image('favicon.webp', 'Favicon'),
	whatsapp: '5512981243007',
	phone_display: '12 98124-3007',
	email: 'casasdosono@gmail.com',
	instagram: 'casasdosono',
	footer_title: 'Casas do Sono',
	footer_about: about,
	footer_links: [
		{ label: 'Wind Guru', url: 'https://www.windguru.cz/', icon: 'wind' },
		{ label: 'Climatempo', url: 'https://www.climatempo.com.br/', icon: 'weather' },
	],
});

await fill('home', {
	stay_details_label: 'Ver detalhes',
	capacity_empty: 'Capacidade a confirmar',
	detail_place: 'Praia do Sono',
	detail_capacity_label: 'Capacidade',
	detail_features_label: 'Destaques',
	consult_availability_label: 'Consultar disponibilidade',
	hero_video: () => upload('praia-do-sono.mp4', 'video/mp4', 'Vídeo da Praia do Sono'),
	hero_title: 'Casas',
	hero_title_emphasis: 'do Sono',
	hero_lead: 'Casas e chalés entre a areia e a mata, numa praia onde só se chega a pé ou de barco.',
	hero_cta_label: 'Ver hospedagens',
	hero_caption: 'Praia do Sono, vista de cima',
	intro_kicker: 'A praia',
	intro_title: 'Sem estrada até a areia.',
	intro_title_emphasis: 'Só trilha, barco e mar.',
	intro_text:
		'A Praia do Sono fica dentro da Reserva Ecológica da Juatinga, no extremo sul de Paraty. As Casas do Sono são hospedagens simples, à sombra das amendoeiras, para quem quer dormir ouvindo as ondas.',
	intro_link_label: 'Conhecer as hospedagens',
	about_eyebrow: 'Sobre nós',
	about_title: 'Seu portal para o paraíso.',
	about_text: about,
	about_image: () => image('sobre-1.webp', 'Equipe Casas do Sono'),
	about_image_alt: 'Integrante da equipe Casas do Sono sorrindo junto à janela, com a praia ao fundo',
	about_image_2: () => image('sobre-2.webp', 'Equipe Casas do Sono'),
	about_image_2_alt: 'Integrante da equipe Casas do Sono sorrindo em frente às árvores',
	stays_title: 'Hospedagens',
	stays_text: 'Três lugares para ficar na Praia do Sono. Escolha uma hospedagem para ver os detalhes e consultar datas.',
	stays_link_label: 'Ver todas as hospedagens',
	getting_title: 'Como chegar',
	getting_text:
		'De Paraty, siga pela BR-101 no sentido Ubatuba até a entrada do Condomínio Laranjeiras. A partir dali, o caminho continua a pé ou de barco.',
	getting_map_label: 'Abrir no mapa',
	getting_map_url: 'https://www.google.com/maps/search/?api=1&query=Praia+do+Sono+Paraty+RJ',
	routes: [
		{
			title: 'Trilha da Vila Oratório',
			text: 'Uma trilha moderada, que leva de 1 a 1:30 horas, ideal para os amantes da aventura e natureza.',
		},
		{
			title: 'Barco da Vila Oratório',
			text: 'Para quem prefere uma viagem mais tranquila, é possível chegar à Praia do Sono de barco. O trajeto dura cerca de 10 minutos.',
		},
	],
	tips_eyebrow: 'Recomendações',
	tips_title: 'Dicas Essencias para o Praia do Sono',
	tips: [
		{
			icon: 'anchor',
			title: 'Chegada Tranquila',
			text: 'Se você prefere evitar a trilha, o barco é uma excelente opção. Chegue rápido e sem esforço, aproveitando a vista do mar logo no início da viagem.',
		},
		{
			icon: 'bag',
			title: 'Traga o Essencial',
			text: 'A Praia do Sono tem comércios locais, mas recomendamos trazer protetor solar, repelente, lanches e água para maior qualidade.',
		},
		{
			icon: 'leaf',
			title: 'Viva a Natureza',
			text: 'Aproveite para fazer trilhas, praticar esportes aquáticos ou simplesmente relaxar na areia branca. Este é um local para desacelerar e se reconectar com a natureza.',
		},
		{
			icon: 'wifi',
			title: 'Físico Conectado',
			text: 'Não se preocupe com a conectividade. Nossas casas e chalés possuem Wi-Fi, ideal para quem precisa gerenciar contato ou trabalho à distância.',
		},
	],
	food_title: 'Onde comer',
	food_text:
		'Na praia tem lanchonetes, restaurantes, vendinhas e padaria. Dá para almoçar comida caiçara de frente para o mar, tomar um açaí no fim da tarde e garantir o pão do café da manhã sem precisar sair da Praia do Sono.',
	food_image: () => image('onde-comer.webp', 'Restaurante na Praia do Sono'),
	food_image_alt: 'Fachada colorida de um restaurante na Praia do Sono, com placas de madeira pintadas à mão',
	tours_title: 'Passeios de barco',
	tours_text: 'Passeios de barco e guia turístico pelas praias da região:',
	tours_places: ['Antigos', 'Antiguinhos', 'Ponta Negra', 'Galhetas', 'Trindade', 'Cachoeira do Saco Bravo'],
	tours_image: () => image('passeios-de-barco.webp', 'Passeio de barco'),
	tours_image_alt: 'Proa de um barco no mar verde, com a serra coberta de mata ao fundo',
});

if (created.stays.has('name')) await api('POST', '/items/stays', [
	{
		sort: 2,
		name: 'Chalé Coral',
		kind: 'Chalé',
		image: await image('stays/chale-coral.webp', 'Chalé Coral'),
		image_alt: 'Varanda do Chalé Coral com rede azul, mesa de madeira e vista para a areia, as amendoeiras e o mar',
		summary: 'Varanda aberta para a areia, com rede e mesa, de frente para o mar e à sombra das amendoeiras.',
		features: [
			{ icon: 'deck', text: 'Varanda voltada para o mar' },
			{ icon: 'airline_seat_flat', text: 'Rede na varanda' },
			{ icon: 'table_restaurant', text: 'Mesa externa' },
			{ icon: 'park', text: 'Sombra de amendoeiras' },
		],
	},
	{
		sort: 3,
		name: 'Chalé da Barra',
		kind: 'Chalé',
		image: await image('stays/chale-da-barra.webp', 'Chalé da Barra'),
		image_alt: 'Vista da janela do Chalé da Barra: rede laranja, amendoeiras e o mar ao fundo',
		summary: 'Da janela, a rede, as amendoeiras e o mar logo à frente.',
		features: [
			{ icon: 'waves', text: 'Vista para o mar' },
			{ icon: 'airline_seat_flat', text: 'Rede na varanda' },
			{ icon: 'park', text: 'Amendoeiras em frente' },
		],
	},
	{
		sort: 4,
		name: 'Casa Marinheiro',
		kind: 'Casa',
		image: await image('stays/casa-marinheiro.webp', 'Casa Marinheiro'),
		image_alt:
			'Varanda coberta da Casa Marinheiro com rede branca, banco de madeira, mesa e churrasqueira junto a parede verde',
		summary: 'Casa com varanda coberta, rede, churrasqueira e mesa para refeições ao ar livre, cercada de verde.',
		capacity_label: 'Ideal para 7 pessoas',
		features: [
			{ icon: 'king_bed', text: 'Quarto com 2 camas de casal' },
			{ icon: 'bed', text: 'Quarto com cama de casal e de solteiro' },
			{ icon: 'bathroom', text: '2 banheiros' },
			{ icon: 'cooking', text: 'Cozinha com utensílios básicos' },
			{ icon: 'tv', text: 'Sala com TV' },
			{ icon: 'outdoor_grill', text: 'Churrasqueira' },
			{ icon: 'shower', text: 'Ducha' },
			{ icon: 'yard', text: 'Quintal privativo' },
			{ icon: 'wifi', text: 'Wi-Fi' },
		],
	},
	{
		sort: 5,
		name: 'Casa Laranja',
		kind: 'Casa',
		capacity_label: 'Ideal para 10 pessoas',
		image: await image('stays/casa-laranja.webp', 'Casa Laranja'),
		image_alt: 'Varanda coberta da Casa Laranja, de parede salmão e vigas de madeira, com rede estampada e banco de madeira',
		summary: 'Casa ampla com quatro quartos, duas suítes e varanda coberta com rede, para grupos grandes.',
		features: [
			{ icon: 'bed', text: '2 quartos com cama de casal' },
			{ icon: 'bedroom_parent', text: '2 suítes com cama de casal e de solteiro' },
			{ icon: 'bathroom', text: 'Banheiro social' },
			{ icon: 'weekend', text: 'Sala espaçosa' },
			{ icon: 'cooking', text: 'Cozinha' },
			{ icon: 'outdoor_grill', text: 'Churrasqueira' },
			{ icon: 'tv', text: 'Televisão' },
			{ icon: 'airline_seat_flat', text: 'Rede na varanda' },
			{ icon: 'mode_fan', text: 'Ventilador em todos os quartos' },
			{ icon: 'local_laundry_service', text: 'Lavanderia' },
			{ icon: 'wifi', text: 'Wi-Fi' },
		],
	},
	{
		sort: 6,
		name: 'Chalé Onda',
		kind: 'Chalé',
		capacity_label: 'Ideal para 5 pessoas',
		image: await image('stays/chale-onda.webp', 'Chalé Onda'),
		image_alt: 'Interior do Chalé Onda com banco de madeira e porta de vidro aberta para a areia, a amendoeira e o mar',
		summary: 'Porta de vidro aberta para a areia, com o mar e as amendoeiras logo à frente.',
		features: [
			{ icon: 'king_bed', text: 'Cama de casal' },
			{ icon: 'single_bed', text: 'Bicama' },
			{ icon: 'bed', text: 'Colchão extra de solteiro' },
			{ icon: 'kitchen', text: 'Geladeira' },
			{ icon: 'cooking', text: 'Fogão cooktop' },
			{ icon: 'coffee_maker', text: 'Cafeteira' },
			{ icon: 'bakery_dining', text: 'Sanduicheira' },
			{ icon: 'mode_fan', text: '2 ventiladores de chão' },
			{ icon: 'waves', text: 'Vista para o mar' },
			{ icon: 'wifi', text: 'Wi-Fi' },
		],
	},
	{
		sort: 7,
		name: 'Chalé Pé na Areia',
		kind: 'Chalé',
		capacity_label: 'Ideal para 2 ou 3 pessoas',
		image: await image('stays/chale-pe-na-areia.webp', 'Chalé Pé na Areia'),
		image_alt: 'Quarto do Chalé Pé na Areia com cama de casal, teto de madeira e porta de vidro aberta para a praia',
		summary: 'Da cama, a porta de vidro se abre direto para a areia e o mar.',
		features: [
			{ icon: 'king_bed', text: 'Cama de casal' },
			{ icon: 'bed', text: 'Colchão extra de solteiro' },
			{ icon: 'cooking', text: 'Pia e fogão cooktop' },
			{ icon: 'restaurant', text: 'Utensílios básicos de cozinha' },
			{ icon: 'kitchen', text: 'Frigobar' },
			{ icon: 'mode_fan', text: 'Ventilador' },
			{ icon: 'bathroom', text: 'Banheiro' },
			{ icon: 'waves', text: 'Vista para o mar' },
			{ icon: 'wifi', text: 'Wi-Fi' },
			{ icon: 'stairs', text: 'Chalé no andar de cima com entrada individual' },
		],
	},
	{
		sort: 1,
		name: 'Chalé Morada',
		kind: 'Chalé',
		capacity_label: 'Ideal para 2 ou 4 pessoas',
		image: await image('stays/chale-morada.webp', 'Chalé Morada'),
		image_alt: 'Quarto do Chalé Morada com cama de casal, taças sobre a mesa e janela de vidro de frente para o mar',
		summary: 'Quarto aconchegante com janela de frente para as ondas e cozinha completa para pequenas refeições.',
		features: [
			{ icon: 'king_bed', text: 'Cama de casal' },
			{ icon: 'bed', text: 'Colchão extra de casal' },
			{ icon: 'cooking', text: 'Cooktop' },
			{ icon: 'kitchen', text: 'Frigobar' },
			{ icon: 'coffee_maker', text: 'Cafeteira' },
			{ icon: 'bakery_dining', text: 'Sanduicheira' },
			{ icon: 'blender', text: 'Liquidificador' },
			{ icon: 'restaurant', text: 'Copos, talheres e panelas' },
			{ icon: 'wine_bar', text: '2 taças' },
			{ icon: 'water_bottle', text: 'Garrafa térmica' },
			{ icon: 'mode_fan', text: 'Ventilador' },
			{ icon: 'bathroom', text: 'Banheiro' },
			{ icon: 'airline_seat_flat', text: 'Rede na varanda' },
			{ icon: 'waves', text: 'Vista para o mar' },
			{ icon: 'wifi', text: 'Wi-Fi' },
		],
	},
]);

console.log('done');
