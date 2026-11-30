// Drawing the H3 cells of a result on a map
import { cellToBoundary } from 'h3-js';
import { LngLatBounds, type ExpressionSpecification } from 'maplibre-gl';
import type { Feature, Polygon, Position } from 'geojson';
import type { Row } from './analysis/types';

/** Sequential blue ramp, from low to high values. */
export const RAMP = ['#cde2fb', '#86b6ef', '#3987e5', '#1c5cab', '#0d366b'];
export const METRICS = [
	{ column: 'n_records', label: 'Records' },
	{ column: 'n_species', label: 'Species' },
	{ column: 'n_datasets', label: 'Datasets' }
];
/** More cells than this make a map too slow. */
export const MAX_CELLS = 100_000;

export function cellFeatures(cells: Row[]): Feature<Polygon>[] {
	return cells.slice(0, MAX_CELLS).map((row) => {
		const ring: Position[] = cellToBoundary(row.cell as string, true);
		// cells crossing the antimeridian
		const longitudes = ring.map((p) => p[0]);
		if (Math.max(...longitudes) - Math.min(...longitudes) > 180) {
			for (const p of ring) if (p[0] < 0) p[0] += 360;
		}
		return { type: 'Feature', properties: row, geometry: { type: 'Polygon', coordinates: [ring] } };
	});
}

export function boundsOfCells(features: Feature<Polygon>[]): LngLatBounds {
	const bounds = new LngLatBounds();
	for (const f of features) bounds.extend(f.geometry.coordinates[0][0] as [number, number]);
	return bounds;
}

/** The colours of the cells for a metric, with the range of its values. */
export function cellColors(cells: Row[], metric: string, logarithmic: boolean) {
	let min = Infinity;
	let max = -Infinity;
	for (const row of cells) {
		const value = Number(row[metric]);
		if (value < min) min = value;
		if (value > max) max = value;
	}
	if (!Number.isFinite(min)) [min, max] = [0, 0];

	// cells without a value (no species) are left out of the logarithmic scale
	const useLog = logarithmic && max > Math.max(1, min);

	let fill: ExpressionSpecification | string = RAMP[2];
	if (min !== max) {
		const scale = (v: number) => (useLog ? Math.log10(Math.max(1, v)) : v);
		const [lo, hi] = [scale(min), scale(max)];
		const value: ExpressionSpecification = useLog
			? ['log10', ['max', 1, ['get', metric]]]
			: ['get', metric];
		fill = [
			'interpolate',
			['linear'],
			value,
			...RAMP.flatMap((color, i) => [lo + (i / (RAMP.length - 1)) * (hi - lo), color])
		] as ExpressionSpecification;
	}
	return { min, max, useLog, fill };
}
