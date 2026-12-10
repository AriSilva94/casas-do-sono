import { fetchCalendar, todayInSaoPaulo } from './airbnb.js';
import { planSync } from './plan.js';

const FETCH_TIMEOUT_MS = 10000;

export default ({ schedule }, { services, getSchema, database, logger }) => {
	let running = false;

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
			await saveStatus(stay, [`Não foi possível ler o Airbnb (${formatDateTime(new Date())}): ${error.message}`, ...standing].join('\n'));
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
				problems.push(conflictLine(error.message));
			}
		};
		const conflict = (item) => (message) => `Conflito: reserva do Airbnb de ${formatDay(item.check_in)} a ${formatDay(item.check_out)} — ${message}`;

		for (const id of plan.cancel) {
			await write(
				() => reservationsService.updateOne(id, { status: 'cancelled' }),
				(message) => `Erro ao cancelar reserva ${id}: ${message}`,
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
				(message) => `Erro ao vincular reserva ${item.id}: ${message}`,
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
