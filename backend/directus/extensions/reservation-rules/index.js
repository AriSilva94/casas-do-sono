
class InvalidReservation extends Error {
	name = 'DirectusError';
	code = 'INVALID_PAYLOAD';
	status = 400;
	extensions = {};
}

const day = (value) => {
	if (typeof value === 'string') return value.slice(0, 10);
	const pad = (n) => String(n).padStart(2, '0');
	return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
};
const br = (iso) => iso.split('-').reverse().join('/');

async function check(database, reservation, ignoreIds) {
	const { stay, status, check_in, check_out } = reservation;
	if (status === 'cancelled' || !stay || !check_in || !check_out) return;
	const from = day(check_in);
	const to = day(check_out);
	if (to <= from) throw new InvalidReservation('A saída precisa ser depois da entrada.');

	const clash = await database('reservations')
		.where({ stay: typeof stay === 'object' ? stay.id : stay, status: 'confirmed' })
		.where('check_in', '<', to)
		.where('check_out', '>', from)
		.whereNotIn('id', ignoreIds)
		.first();
	if (clash) {
		const who = clash.guest_name ? ` (${clash.guest_name})` : '';
		throw new InvalidReservation(
			`Esta hospedagem já está ocupada de ${br(day(clash.check_in))} a ${br(day(clash.check_out))}${who}.`,
		);
	}
}

const idOf = (value) => (value && typeof value === 'object' ? value.id : value);

async function stayImage(database, stay) {
	if (!idOf(stay)) return null;
	const row = await database('stays').select('image').where('id', idOf(stay)).first();
	return row?.image ?? null;
}

export default ({ filter, action }, { services, getSchema }) => {
	filter('reservations.items.create', async (payload, _meta, { database }) => {
		await check(database, { status: 'confirmed', ...payload }, []);
		return { ...payload, stay_image: await stayImage(database, payload.stay) };
	});

	filter('reservations.items.update', async (payload, { keys }, { database }) => {
		const current = await database('reservations').whereIn('id', keys);
		for (const row of current) await check(database, { ...row, ...payload }, keys);
		if (!('stay' in payload)) return payload;
		return { ...payload, stay_image: await stayImage(database, payload.stay) };
	});

	action('stays.items.update', async ({ payload, keys }) => {
		if (!('image' in payload)) return;
		const reservations = new services.ItemsService('reservations', { schema: await getSchema() });
		await reservations.updateByQuery(
			{ filter: { stay: { _in: keys } }, limit: -1 },
			{ stay_image: idOf(payload.image) ?? null },
			{ emitEvents: false },
		);
	});
};
