import type { Row } from './analysis/types';

export function download(filename: string, content: string, type: string) {
	const url = URL.createObjectURL(new Blob([content], { type }));
	const link = document.createElement('a');
	link.href = url;
	link.download = filename;
	link.click();
	URL.revokeObjectURL(url);
}

export function toCsv(rows: Row[]): string {
	if (!rows.length) return '';
	const columns = Object.keys(rows[0]);
	const escape = (value: unknown) => {
		const s = String(value ?? '');
		return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
	};
	return [columns.join(','), ...rows.map((r) => columns.map((c) => escape(r[c])).join(','))].join(
		'\n'
	);
}

/** A file name made from a title. */
export const slug = (text: string) =>
	text
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '') || 'abra';
