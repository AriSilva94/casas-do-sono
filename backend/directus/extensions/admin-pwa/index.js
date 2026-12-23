import { fileURLToPath } from 'node:url';

const iconsDir = fileURLToPath(new URL('./icons/', import.meta.url));
const icons = new Set(['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png']);

const manifest = JSON.stringify({
	id: '../admin/',
	name: 'Painel Casas do Sono',
	short_name: 'Painel',
	description: 'Reservas e conteúdo do site Casas do Sono.',
	start_url: '../admin/content/reservations',
	scope: '../admin/',
	display: 'standalone',
	lang: 'pt-BR',
	background_color: '#ede4d3',
	theme_color: '#1f5a5e',
	icons: [
		{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
		{ src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
		{ src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
	],
});

export default ({ init, embed }) => {
	embed(
		'head',
		`<link rel="manifest" href="../pwa/manifest.webmanifest" />
		<link rel="apple-touch-icon" href="../pwa/apple-touch-icon.png" />
		<meta name="apple-mobile-web-app-title" content="Painel" />
		<meta name="theme-color" content="#1f5a5e" />`,
	);

	init('routes.custom.before', ({ app }) => {
		app.get('/pwa/manifest.webmanifest', (_req, res) => {
			res.type('application/manifest+json').set('Cache-Control', 'no-cache').send(manifest);
		});
		app.get('/pwa/:icon', (req, res, next) => {
			if (!icons.has(req.params.icon)) return next();
			res.set('Cache-Control', 'max-age=86400').sendFile(req.params.icon, { root: iconsDir });
		});
	});
};
