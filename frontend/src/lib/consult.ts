import { parseIso } from './dates.ts';

export function consultUrl(
	whatsapp: string,
	message: string,
	stayName?: string,
	start?: string | null,
	end?: string | null,
) {
	const fmt = (s: string) => parseIso(s).toLocaleDateString('pt-BR');
	const dates = start && end ? ` de ${fmt(start)} a ${fmt(end)}` : '';
	const opening = (message ?? '').replace(/[.\s]+$/, '');
	const text = `${opening}${stayName ? ` para ${stayName}` : ''}${dates}.`;
	return `https://wa.me/${(whatsapp ?? '').replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
}
