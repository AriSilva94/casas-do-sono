import { nightsBetween, parseIso, stayFree, toIso } from '../lib/dates.ts';

type RangeChange = (start: string | null, end: string | null) => void;

interface CalendarLabels {
	checkin: string;
	checkout: string;
	nights: (count: number) => string;
}

const MONTHS_AHEAD = 12;
const TWO_MONTHS_MIN_WIDTH = 520;
const monthFormat = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
const dayFormat = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long' });

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '') {
	const node = document.createElement(tag);
	node.className = className;
	node.textContent = text;
	return node;
}

export function createCalendar(root: HTMLElement, onChange: RangeChange, labels: CalendarLabels) {
	const hint = root.querySelector<HTMLElement>('[data-cal-hint]')!;
	const months = root.querySelector<HTMLElement>('[data-cal-months]')!;
	const prev = root.querySelector<HTMLButtonElement>('[data-cal-prev]')!;
	const next = root.querySelector<HTMLButtonElement>('[data-cal-next]')!;

	let booked = new Set<string>();
	let start: string | null = null;
	let end: string | null = null;
	let hover: string | null = null;
	let offset = 0;
	let cols = 1;
	let cells: { button: HTMLButtonElement; date: string }[] = [];

	function pick(date: string) {
		if (start && !end && date > start && stayFree(booked, start, date)) end = date;
		else if (!booked.has(date)) [start, end] = [date, null];
		else return;
		paint();
		onChange(start, end);
	}

	function build() {
		const today = new Date();
		cells = [];
		months.replaceChildren(
			...Array.from({ length: cols }, (_, i) => {
				const first = new Date(today.getFullYear(), today.getMonth() + offset + i, 1);
				const title = monthFormat.format(first).replace(/^./, (c) => c.toUpperCase());
				const month = el('div', 'cal-month');
				const grid = el('div', 'cal-grid');
				grid.setAttribute('role', 'group');
				grid.setAttribute('aria-label', title);

				for (const weekday of 'DSTQQSS') {
					const label = el('span', 'cal-weekday', weekday);
					label.setAttribute('aria-hidden', 'true');
					grid.append(label);
				}
				for (let blank = 0; blank < first.getDay(); blank++) grid.append(document.createElement('span'));

				const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
				for (let n = 1; n <= daysInMonth; n++) {
					const date = toIso(new Date(first.getFullYear(), first.getMonth(), n));
					const button = el('button', 'cal-day', String(n));
					button.type = 'button';
					button.addEventListener('click', () => pick(date));
					button.addEventListener('mouseenter', () => {
						if (hover === date) return;
						hover = date;
						paint();
					});
					cells.push({ button, date });
					grid.append(button);
				}

				month.append(el('p', 'cal-title', title), grid);
				return month;
			}),
		);
		prev.disabled = offset <= 0;
		next.disabled = offset >= MONTHS_AHEAD - cols;
		paint();
	}

	function paint() {
		const today = toIso(new Date());
		const previewEnd = !end && start && hover && hover > start && stayFree(booked, start, hover) ? hover : null;
		const rangeEnd = end ?? previewEnd;

		for (const { button, date } of cells) {
			const past = date < today;
			const isBooked = booked.has(date);
			const isStart = date === start;
			const isEnd = date === rangeEnd;
			const inRange = !!start && !!rangeEnd && date > start && date < rangeEnd;
			const selectable = !past && !isBooked;
			const outOfReach = !!start && !end && date > start && !stayFree(booked, start, date);

			button.disabled = !selectable;
			button.className = [
				'cal-day',
				past ? 'is-past' : isBooked ? 'is-booked' : outOfReach ? 'is-out' : '',
				inRange ? 'is-range' : '',
				isStart || isEnd ? 'is-selected' : '',
				isStart && rangeEnd && !isEnd ? 'is-range-start' : '',
				isEnd && !isStart ? 'is-range-end' : '',
				!isStart && !isEnd && !inRange && hover === date && selectable ? 'is-hover' : '',
			]
				.filter(Boolean)
				.join(' ');

			const state = isStart ? 'entrada' : isEnd ? 'saída' : past ? 'data passada' : isBooked ? 'indisponível' : 'disponível';
			button.setAttribute('aria-label', `${dayFormat.format(parseIso(date))}, ${state}`);
			button.setAttribute('aria-pressed', String(isStart || isEnd));
		}

		hint.textContent = !start ? labels.checkin : !end ? labels.checkout : labels.nights(nightsBetween(start, end));
	}

	const shift = (delta: number) => {
		offset = Math.min(MONTHS_AHEAD - cols, Math.max(0, offset + delta));
		build();
	};
	prev.addEventListener('click', () => shift(-1));
	next.addEventListener('click', () => shift(1));
	months.addEventListener('mouseleave', () => {
		hover = null;
		paint();
	});

	new ResizeObserver(() => {
		const fit = root.clientWidth >= TWO_MONTHS_MIN_WIDTH ? 2 : 1;
		if (fit === cols) return;
		cols = fit;
		shift(0);
	}).observe(root);

	return {
		open(bookedDates: string[]) {
			booked = new Set(bookedDates);
			start = end = hover = null;
			offset = 0;
			build();
		},
		clear() {
			start = end = null;
			paint();
			onChange(null, null);
		},
	};
}
