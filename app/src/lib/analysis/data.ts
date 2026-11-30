// The condensed data on the server: where they are and which files an area needs
import { base } from '$app/paths';
import { partitionsForArea } from './area';
import type { StudyAreaGeometry } from './types';

export interface Manifest {
	version: number;
	generated: string;
	resolution: number;
	partition_resolution: number;
	/** For each cell: rows, records and size in bytes of its file. */
	partitions: Record<string, [rows: number, records: number, bytes: number]>;
}

/** Absolute address of the folder with the data. */
export function dataUrl(file = ''): string {
	const root = import.meta.env.VITE_DATA_URL || `${base}/data`;
	return new URL(`${root.replace(/\/+$/, '')}/${file}`, location.href).href;
}

export const partitionUrl = (manifest: Manifest, id: string) =>
	dataUrl(`cell_res${manifest.partition_resolution}=${id}/data.parquet`);

export async function loadManifest(): Promise<Manifest> {
	const url = dataUrl('manifest.json');
	const response = await fetch(url, { cache: 'no-cache' });
	if (!response.ok) throw new Error(`The data were not found: ${url} (${response.status}).`);
	const manifest = (await response.json().catch(() => null)) as Manifest | null;
	if (!manifest?.partitions) throw new Error(`${url} is not a manifest of the condensed data.`);
	return manifest;
}

export interface Selection {
	ids: string[];
	rows: number;
	records: number;
	bytes: number;
}

/** The files to read for an area, with their total size. */
export function selectPartitions(geometry: StudyAreaGeometry, manifest: Manifest): Selection {
	const wanted = partitionsForArea(geometry, manifest.partition_resolution);
	const selection: Selection = { ids: [], rows: 0, records: 0, bytes: 0 };
	for (const id of wanted) {
		const entry = manifest.partitions[id];
		if (!entry) continue;
		selection.ids.push(id);
		selection.rows += entry[0];
		selection.records += entry[1];
		selection.bytes += entry[2];
	}
	selection.ids.sort();
	return selection;
}

/**
 * Limits of an analysis in the browser; larger areas are only offered as an R script.
 * The largest test, on a powerful computer, read 7.8 million rows from 10 files. Each
 * file needs many requests, so their number is limited too.
 */
export const MAX_ROWS = Number(import.meta.env.VITE_MAX_ROWS) || 8_000_000;
export const MAX_FILES = Number(import.meta.env.VITE_MAX_FILES) || 100;

export const isTooLarge = (selection: Selection) =>
	selection.rows > MAX_ROWS || selection.ids.length > MAX_FILES;
