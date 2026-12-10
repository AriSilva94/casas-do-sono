const reservedEvents = (events) => events.filter((e) => e.summary === 'Reserved' && e.uid && e.start && e.end);

export function planSync({ events, reservations, today, firstSync }) {
	const reserved = reservedEvents(events);
	const liveUids = new Set(events.filter((e) => e.summary === 'Reserved' && e.uid).map((e) => e.uid));
	const byUid = new Map(reservations.filter((r) => r.external_uid).map((r) => [r.external_uid, r]));
	const adoptable = firstSync ? reservations.filter((r) => r.source === 'direct' && r.status === 'confirmed' && !r.external_uid) : [];
	const plan = { create: [], update: [], adopt: [], cancel: [] };

	for (const event of reserved) {
		if (event.end < today) continue;
		const existing = byUid.get(event.uid);
		if (existing) {
			if (existing.check_in !== event.start || existing.check_out !== event.end || existing.status !== 'confirmed') {
				plan.update.push({ id: existing.id, check_in: event.start, check_out: event.end, status: 'confirmed' });
			}
			continue;
		}
		const index = adoptable.findIndex((r) => r.check_in === event.start && r.check_out === event.end);
		if (index >= 0) {
			plan.adopt.push({ id: adoptable[index].id, external_uid: event.uid });
			adoptable.splice(index, 1);
			continue;
		}
		plan.create.push({ external_uid: event.uid, check_in: event.start, check_out: event.end, notes: event.description });
	}

	for (const r of reservations) {
		if (r.source === 'airbnb' && r.status === 'confirmed' && r.check_out >= today && !liveUids.has(r.external_uid)) plan.cancel.push(r.id);
	}
	return plan;
}

export function findClash(events, from, to) {
	return reservedEvents(events).find((e) => e.start < to && e.end > from);
}
