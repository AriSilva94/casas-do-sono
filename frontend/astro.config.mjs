// @ts-check
import node from '@astrojs/node';
import { defineConfig, envField } from 'astro/config';

export default defineConfig({
	output: 'server',
	adapter: node({ mode: 'standalone' }),
	server: { port: 3000 },
	env: {
		schema: {
			DIRECTUS_URL: envField.string({ context: 'server', access: 'secret', default: 'http://localhost:8055' }),
			ASSETS_URL: envField.string({ context: 'server', access: 'secret', optional: true }),
		},
	},
});
