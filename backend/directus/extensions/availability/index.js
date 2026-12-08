export default {
	id: 'availability',
	handler: (router, { database }) => {
		router.get('/', async (_req, res, next) => {
			try {
				const recent = day(new Date(Date.now() - 2 * 864e5));
				const rows = await database('reservations')
					.select('stay', 'check_in', 'check_out')
					.where('status', 'confirmed')
					.whereNotNull('stay')
					.where('check_out', '>', recent);
				res.json({ data: rows.map((row) => ({ stay: row.stay, from: day(row.check_in), to: day(row.check_out) })) });
			} catch (error) {
				next(error);
			}
		});
	},
};

function day(value) {
	if (typeof value === 'string') return value.slice(0, 10);
	const pad = (n) => String(n).padStart(2, '0');
	return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
}
