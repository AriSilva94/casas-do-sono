const pad = (n: number) => String(n).padStart(2, '0');

export const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function parseIso(s: string) {
	const [y, m, d] = s.split('-').map(Number);
	return new Date(y, m - 1, d);
}

export function addDays(s: string, n: number) {
	const d = parseIso(s);
	d.setDate(d.getDate() + n);
	return toIso(d);
}

export const nightsBetween = (start: string, end: string) =>
	Math.round((parseIso(end).getTime() - parseIso(start).getTime()) / 864e5);

export interface Period {
	from: string;
	to: string;
}

const MAX_NIGHTS = 730;

export function expandPeriods(periods: Period[]) {
	const nights = new Set<string>();
	for (const { from, to } of periods) {
		if (!from || !to) continue;
		for (let d = from, n = 0; d < to && n < MAX_NIGHTS; d = addDays(d, 1), n++) nights.add(d);
	}
	return [...nights].sort();
}

export function expandWeekdays(weekdays: (string | number)[], from: string, days: number) {
	const blocked = new Set(weekdays.map(Number));
	const dates: string[] = [];
	if (!blocked.size) return dates;
	for (let d = from, n = 0; n < days; d = addDays(d, 1), n++) if (blocked.has(parseIso(d).getDay())) dates.push(d);
	return dates;
}

export function stayFree(booked: Set<string>, start: string, end: string) {
	for (let d = start; d <= end; d = addDays(d, 1)) if (booked.has(d)) return false;
	return true;
}
