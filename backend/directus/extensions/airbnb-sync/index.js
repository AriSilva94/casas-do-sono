import { fetchCalendar, hostCalendarUrl, listingId, todayInSaoPaulo } from './airbnb.js';
import { findClash, planSync } from './plan.js';

const FETCH_TIMEOUT_MS = 10000;
const SAVE_FETCH_TIMEOUT_MS = 5000;
const RESERVATION_WATCHED_FIELDS = ['stay', 'check_in', 'check_out', 'status'];
const CLEARED_MARKS = { airbnb_status: null, airbnb_block_url: null };

class InvalidPayload extends Error {
	name = 'DirectusError';
	code = 'INVALID_PAYLOAD';
	status = 400;
	extensions = {};
}

export default ({ schedule, filter, action }, { services, getSchema, database, logger, env }) => {
	let running = false;

	const validateStayLink = async (payload, { keys } = {}) => {
		if (!('ical_airbnb_url' in payload)) return payload;
		const url = typeof payload.ical_airbnb_url === 'string' ? payload.ical_airbnb_url.trim() : '';
		const id = url ? listingId(url) : null;
		if (url && !id) throw new InvalidPayload("Cole o link de 'Exportar calendário' do anúncio no Airbnb (termina em .ics).");
		const fields = url ? { ical_airbnb_url: url, airbnb_calendar_url: hostCalendarUrl(id) } : { ical_airbnb_url: null, airbnb_calendar_url: null };
		if (keys) {
			const current = await database('stays').whereIn('id', keys).select('ical_airbnb_url');
			if (current.some((stay) => (stay.ical_airbnb_url || null) !== (url || null))) {
				return { ...payload, ...fields, ical_synced_at: null, ical_sync_status: null };
			}
		}
		return { ...payload, ...fields };
	};

	filter('stays.items.create', validateStayLink);
	filter('stays.items.update', validateStayLink);

	action('stays.items.create', async ({ key }) => {
		const base = String(env.PUBLIC_URL ?? '').replace(/\/+$/, '');
		await database('stays').where('id', key).update({ ical_export_url: `${base}/ical/${key}` });
	});

	const checkReservation = async (row, calendars) => {
		const stayId = row.stay && typeof row.stay === 'object' ? row.stay.id : row.stay;
		if (!stayId || row.source === 'airbnb') return null;
		if (row.status !== 'confirmed') return CLEARED_MARKS;
		const stay = await database('stays').select('id', 'ical_airbnb_url', 'airbnb_calendar_url', 'ical_sync_status').where('id', stayId).first();
		if (!stay?.ical_airbnb_url) return CLEARED_MARKS;
		if (!row.check_in || !row.check_out) return null;

		const from = day(row.check_in);
		const to = day(row.check_out);
		if (!calendars.has(stay.id)) {
			try {
				calendars.set(stay.id, await fetchCalendar(stay.ical_airbnb_url, SAVE_FETCH_TIMEOUT_MS));
			} catch (error) {
				calendars.set(stay.id, fetchErrorMessage(error));
			}
		}
		const events = calendars.get(stay.id);
		if (Array.isArray(events)) {
			const clash = findClash(events, from, to);
			if (clash) throw new InvalidPayload(`Estas datas já foram reservadas no Airbnb (${formatDay(clash.start)} a ${formatDay(clash.end)}).`);
		} else {
			const warning = `Não foi possível conferir o Airbnb ao salvar a reserva de ${formatDay(from)} a ${formatDay(to)}: ${events}.`;
			const lines = (stay.ical_sync_status ?? '').split('\n').filter(Boolean);
			await database('stays').where('id', stay.id).update({ ical_sync_status: [warning, ...lines].join('\n') });
		}
		return { airbnb_status: 'pending', airbnb_block_url: stay.airbnb_calendar_url };
	};

	filter('reservations.items.create', async (payload) => {
		if (payload.source === 'airbnb') return payload;
		const marks = await checkReservation({ status: 'confirmed', ...payload }, new Map());
		return marks ? { ...payload, ...marks } : payload;
	});

	filter('reservations.items.update', async (payload, { keys }) => {
		if (!RESERVATION_WATCHED_FIELDS.some((field) => field in payload)) return payload;
		const current = await database('reservations').whereIn('id', keys);
		const calendars = new Map();
		const results = [];
		for (const row of current) results.push(await checkReservation({ ...row, ...payload }, calendars));
		const found = results.filter(Boolean);
		const marks = found.includes(CLEARED_MARKS) ? CLEARED_MARKS : found.at(-1);
		return marks ? { ...payload, ...marks } : payload;
	});

	schedule('*/15 * * * *', async () => {
		if (running) return;
		running = true;
		try {
			const stays = await database('stays').select('id', 'name', 'ical_airbnb_url', 'ical_synced_at', 'ical_sync_status').whereNotNull('ical_airbnb_url').where('ical_airbnb_url', '!=', '');
			for (const stay of stays) {
				try {
					await syncStay(stay);
				} catch (error) {
					logger.error(`airbnb-sync: stay ${stay.id}: ${error.message}`);
				}
			}
		} catch (error) {
			logger.error(`airbnb-sync: ${error.message}`);
		} finally {
			running = false;
		}
	});

	async function syncStay(stay) {
		let events;
		try {
			events = await fetchCalendar(stay.ical_airbnb_url, FETCH_TIMEOUT_MS);
		} catch (error) {
			const standing = (stay.ical_sync_status ?? '').split('\n').filter((line) => line.startsWith('Conflito:'));
			await saveStatus(stay, [`Não foi possível ler o Airbnb (${formatDateTime(new Date())}): ${fetchErrorMessage(error)}`, ...standing].join('\n'));
			return;
		}

		const rows = await database('reservations').select('id', 'status', 'check_in', 'check_out', 'source', 'external_uid').where('stay', stay.id);
		const reservations = rows.map((row) => ({ ...row, check_in: day(row.check_in), check_out: day(row.check_out) }));
		const plan = planSync({ events, reservations, today: todayInSaoPaulo(), firstSync: !stay.ical_synced_at });
		const problems = await applyPlan(stay, plan);

		await saveStatus(stay, problems.join('\n'), new Date());
	}

	async function applyPlan(stay, plan) {
		const reservationsService = new services.ItemsService('reservations', { schema: await getSchema(), knex: database });
		const problems = [];

		const write = async (action, conflictLine) => {
			try {
				await action();
			} catch (error) {
				problems.push(conflictLine(error));
			}
		};
		const conflict = (item) => (error) =>
			error.code === 'INVALID_PAYLOAD'
				? `Conflito: reserva do Airbnb de ${formatDay(item.check_in)} a ${formatDay(item.check_out)} — ${error.message}`
				: `Erro ao importar reserva do Airbnb de ${formatDay(item.check_in)} a ${formatDay(item.check_out)}: ${error.message}`;

		for (const id of plan.cancel) {
			await write(
				() => reservationsService.updateOne(id, { status: 'cancelled' }),
				(error) => `Erro ao cancelar reserva ${id}: ${error.message}`,
			);
		}
		for (const item of plan.create) {
			await write(
				() => reservationsService.createOne({ stay: stay.id, status: 'confirmed', source: 'airbnb', guest_name: 'Airbnb', ...item }),
				conflict(item),
			);
		}
		for (const item of plan.update) {
			const { id, ...fields } = item;
			await write(() => reservationsService.updateOne(id, fields), conflict(item));
		}
		for (const item of plan.adopt) {
			await write(
				() => reservationsService.updateOne(item.id, { source: 'airbnb', external_uid: item.external_uid }),
				(error) => `Erro ao vincular reserva ${item.id}: ${error.message}`,
			);
		}
		return problems;
	}

	async function saveStatus(stay, status, syncedAt) {
		const previous = new Set((stay.ical_sync_status ?? '').split('\n'));
		const fresh = status.split('\n').filter((line) => line.startsWith('Conflito:') && !previous.has(line));

		const fields = { ical_sync_status: status };
		if (syncedAt) fields.ical_synced_at = syncedAt;
		await database('stays').where('id', stay.id).update(fields);

		if (fresh.length) await notifyOwners(stay, fresh);
	}

	async function notifyOwners(stay, lines) {
		const owners = await database('directus_users')
			.join('directus_roles', 'directus_users.role', 'directus_roles.id')
			.where('directus_roles.name', 'Owner')
			.where('directus_users.status', 'active')
			.select('directus_users.id');
		const notifications = new services.NotificationsService({ schema: await getSchema(), knex: database });
		for (const owner of owners) {
			for (const line of lines) {
				try {
					await notifications.createOne({
						recipient: owner.id,
						subject: `Conflito de reserva no Airbnb — ${stay.name}`,
						message: line,
						collection: 'stays',
						item: String(stay.id),
					});
				} catch (error) {
					logger.error(`airbnb-sync: notification for stay ${stay.id}: ${error.message}`);
				}
			}
		}
	}
};

function day(value) {
	if (typeof value === 'string') return value.slice(0, 10);
	const pad = (n) => String(n).padStart(2, '0');
	return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
}

function fetchErrorMessage(error) {
	if (error.name === 'TimeoutError' || error.name === 'AbortError') return 'Airbnb não respondeu a tempo';
	if (error.name === 'TypeError') return 'Airbnb inacessível';
	return error.message;
}

function formatDay(value) {
	const [, month, date] = value.split('-');
	return `${date}/${month}`;
}

function formatDateTime(date) {
	const parts = Object.fromEntries(
		new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
			.formatToParts(date)
			.map((p) => [p.type, p.value]),
	);
	return `${parts.day}/${parts.month} ${parts.hour}:${parts.minute}`;
}
