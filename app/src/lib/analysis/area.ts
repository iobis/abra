// Geometry of the study area: reading it, testing points and finding the files to read
import { cellToParent, gridDisk, polygonToCellsExperimental, POLYGON_TO_CELLS_FLAGS } from 'h3-js';
import type { Position } from 'geojson';
import type { StudyAreaGeometry } from './types';

export type Bounds = [west: number, south: number, east: number, north: number];

function isGeometry(value: unknown): value is StudyAreaGeometry {
	const type = (value as { type?: unknown } | null)?.type;
	return type === 'Polygon' || type === 'MultiPolygon';
}

/** Rings of every polygon of the area. */
export function polygonsOf(geometry: StudyAreaGeometry): Position[][][] {
	return geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
}

/**
 * The area of a GeoJSON object: a (Multi)Polygon, a Feature, or a FeatureCollection,
 * whose polygons are combined.
 */
export function extractGeometry(value: unknown): StudyAreaGeometry | null {
	if (isGeometry(value)) return value;
	if (!value || typeof value !== 'object') return null;
	const object = value as { type?: unknown; geometry?: unknown; features?: unknown };
	if (object.type === 'Feature') return extractGeometry(object.geometry);
	if (object.type === 'FeatureCollection' && Array.isArray(object.features)) {
		const found = object.features
			.map(extractGeometry)
			.filter((g): g is StudyAreaGeometry => g !== null);
		if (found.length === 0) return null;
		if (found.length === 1) return found[0];
		return { type: 'MultiPolygon', coordinates: found.flatMap(polygonsOf) };
	}
	return null;
}

/** A message explaining why the area cannot be used, or `null` if it can. */
export function geometryProblem(geometry: StudyAreaGeometry): string | null {
	const polygons = polygonsOf(geometry);
	if (!Array.isArray(polygons) || polygons.length === 0) return 'The area has no polygons.';
	for (const rings of polygons) {
		if (!Array.isArray(rings) || rings.length === 0) return 'A polygon of the area has no ring.';
		for (const ring of rings) {
			if (!Array.isArray(ring) || ring.length < 4)
				return 'Every ring needs at least four positions, the last one equal to the first.';
			for (let i = 0; i < ring.length; i++) {
				const [x, y] = ring[i] ?? [];
				if (!Number.isFinite(x) || !Number.isFinite(y))
					return 'The area has positions that are not numbers.';
				if (x < -180 || x > 180 || y < -90 || y > 90)
					return 'Longitudes should be between -180 and 180 and latitudes between -90 and 90 (WGS 84).';
				if (i > 0 && Math.abs(x - ring[i - 1][0]) >= 180)
					return 'An edge is longer than 180° of longitude. Split areas crossing the antimeridian into a MultiPolygon.';
			}
		}
	}
	return null;
}

function ringBounds(ring: Position[]): Bounds {
	const box: Bounds = [Infinity, Infinity, -Infinity, -Infinity];
	for (const [x, y] of ring) {
		box[0] = Math.min(box[0], x);
		box[1] = Math.min(box[1], y);
		box[2] = Math.max(box[2], x);
		box[3] = Math.max(box[3], y);
	}
	return box;
}

export function boundsOf(geometry: StudyAreaGeometry): Bounds {
	const boxes = polygonsOf(geometry).map((rings) => ringBounds(rings[0]));
	return [
		Math.min(...boxes.map((b) => b[0])),
		Math.min(...boxes.map((b) => b[1])),
		Math.max(...boxes.map((b) => b[2])),
		Math.max(...boxes.map((b) => b[3]))
	];
}

function inRing(x: number, y: number, ring: Position[]): boolean {
	let inside = false;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const [xi, yi] = ring[i];
		const [xj, yj] = ring[j];
		if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
	}
	return inside;
}

/** A function telling if a position is inside the area (planar, as in the package). */
export function areaTest(geometry: StudyAreaGeometry): (lng: number, lat: number) => boolean {
	const polygons = polygonsOf(geometry).map((rings) => ({ rings, box: ringBounds(rings[0]) }));
	return (x, y) =>
		polygons.some(
			({ rings, box }) =>
				x >= box[0] &&
				x <= box[2] &&
				y >= box[1] &&
				y <= box[3] &&
				inRing(x, y, rings[0]) &&
				!rings.slice(1).some((hole) => inRing(x, y, hole))
		);
}

/**
 * The cells of `partitionResolution` whose files can hold records of the area.
 *
 * H3 cells do not nest exactly, so a fine cell can lie a little outside the border of
 * its parent. The area is covered with cells two resolutions finer than the partitions
 * (every cell overlapping it, plus their neighbours), and their parents are taken.
 */
export function partitionsForArea(
	geometry: StudyAreaGeometry,
	partitionResolution: number
): Set<string> {
	const [west, south, east, north] = boundsOf(geometry);
	// coarser covering for very large areas, to keep the number of cells small
	const large = (east - west) * (north - south) > 2000;
	const coverResolution = partitionResolution + (large ? 1 : 2);

	const covering = new Set<string>();
	for (const rings of polygonsOf(geometry)) {
		const cells = polygonToCellsExperimental(
			rings as number[][][],
			coverResolution,
			POLYGON_TO_CELLS_FLAGS.containmentOverlapping,
			true
		);
		for (const cell of cells) covering.add(cell);
	}

	const parents = new Set<string>();
	for (const cell of covering) {
		for (const near of gridDisk(cell, 1)) parents.add(cellToParent(near, partitionResolution));
	}
	return parents;
}
