import { buildCalendar, todayInSaoPaulo } from './calendar.js';

export default {
	id: 'ical',
	handler: (router, { database, logger }) => {
		router.get('/:file', async (req, res, next) => {
			try {
				const match = /^(\d+)(\.ics)?$/.exec(req.params.file);
				if (!match) return res.sendStatus(404);
				const stayId = Number(match[1]);
				const stay = await database('stays').select('id', 'blocked_weekdays').where('id', stayId).first();
				if (!stay) return res.sendStatus(404);
				const today = todayInSaoPaulo();
				const rows = await database('reservations')
					.select('id', 'check_in', 'check_out')
					.where({ stay: stayId, status: 'confirmed' })
					.where('check_out', '>=', today);
				const reservations = rows.map((row) => ({ id: row.id, from: day(row.check_in), to: day(row.check_out) }));
				const blockedWeekdays = typeof stay.blocked_weekdays === 'string' ? JSON.parse(stay.blocked_weekdays) : (stay.blocked_weekdays ?? []);
				res.type('text/calendar; charset=utf-8').send(buildCalendar({ reservations, blockedWeekdays, today }));
				await markRead(database, stayId, rows.map((row) => row.id)).catch((error) => logger.error(error, 'ical: failed to record feed read'));
			} catch (error) {
				next(error);
			}
		});
	},
};

async function markRead(database, stayId, reservationIds) {
	await database('stays').where('id', stayId).update({ ical_last_read_at: new Date() });
	if (reservationIds.length === 0) return;
	await database('reservations').whereIn('id', reservationIds).where('airbnb_status', 'pending').update({ airbnb_status: 'synced' });
}

function day(value) {
	if (typeof value === 'string') return value.slice(0, 10);
	const pad = (n) => String(n).padStart(2, '0');
	return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
}
