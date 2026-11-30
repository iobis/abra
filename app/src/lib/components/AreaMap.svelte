<script lang="ts">
	// Map to draw the study area (a rectangle or a polygon) and show the current one
	import * as maplibregl from 'maplibre-gl';
	import 'maplibre-gl/dist/maplibre-gl.css';
	import type { Feature, Position } from 'geojson';
	import type { Attachment } from 'svelte/attachments';
	import { boundsOf } from '$lib/analysis/area';
	import type { StudyAreaGeometry } from '$lib/analysis/types';
	import { basemap } from '$lib/map';

	let {
		geometry,
		version,
		onchange
	}: {
		geometry: StudyAreaGeometry | null;
		/** Changes when the map should move to the area. */
		version: number;
		onchange: (geometry: StudyAreaGeometry | null) => string | null;
	} = $props();

	type Mode = 'rectangle' | 'polygon' | null;

	let mode = $state<Mode>(null);
	let points = $state.raw<Position[]>([]);
	let pointer = $state.raw<Position | null>(null);
	let problem = $state('');
	let map = $state.raw<maplibregl.Map | null>(null);

	const rectangle = ([x1, y1]: Position, [x2, y2]: Position): Position[] => {
		const [w, e] = [Math.min(x1, x2), Math.max(x1, x2)];
		const [s, n] = [Math.min(y1, y2), Math.max(y1, y2)];
		return [
			[w, s],
			[e, s],
			[e, n],
			[w, n],
			[w, s]
		];
	};

	// The shape being drawn, following the pointer
	const draft = $derived.by<Feature[]>(() => {
		if (!mode || !points.length) return [];
		const path = pointer ? [...points, pointer] : points;
		const line =
			mode === 'rectangle'
				? pointer
					? rectangle(points[0], pointer)
					: []
				: [...path, path[0]];
		return [
			{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } },
			...points.map<Feature>((p) => ({
				type: 'Feature',
				properties: {},
				geometry: { type: 'Point', coordinates: p }
			}))
		];
	});

	function start(next: Mode) {
		mode = mode === next ? null : next;
		points = [];
		pointer = null;
		problem = '';
	}

	function finish(ring: Position[]) {
		problem = onchange({ type: 'Polygon', coordinates: [ring] }) ?? '';
		start(null);
	}

	function finishPolygon() {
		if (points.length >= 3) finish([...points, points[0]]);
	}

	function click(event: maplibregl.MapMouseEvent) {
		if (!mode) return;
		const { lng, lat } = event.lngLat;
		const point: Position = [
			Math.round(Math.min(180, Math.max(-180, lng)) * 1e5) / 1e5,
			Math.round(Math.min(90, Math.max(-90, lat)) * 1e5) / 1e5
		];
		if (mode === 'rectangle') {
			if (!points.length) points = [point];
			else if (point[0] !== points[0][0] && point[1] !== points[0][1])
				finish(rectangle(points[0], point));
			return;
		}
		// clicking the first point again closes the polygon
		if (points.length >= 3) {
			const first = event.target.project(points[0] as [number, number]);
			if (Math.hypot(first.x - event.point.x, first.y - event.point.y) < 10) {
				finishPolygon();
				return;
			}
		}
		const last = points.at(-1);
		if (!last || last[0] !== point[0] || last[1] !== point[1]) points = [...points, point];
	}

	const setupMap: Attachment<HTMLDivElement> = (container) => {
		const instance = new maplibregl.Map({
			container,
			style: basemap,
			center: [0, 20],
			zoom: 1.2,
			renderWorldCopies: false,
			attributionControl: { compact: true }
		});
		instance.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
		instance.dragRotate.disable();
		instance.on('load', () => {
			const empty = { type: 'FeatureCollection' as const, features: [] };
			instance.addSource('area', { type: 'geojson', data: empty });
			instance.addSource('draft', { type: 'geojson', data: empty });
			instance.addLayer({
				id: 'area-fill',
				type: 'fill',
				source: 'area',
				paint: { 'fill-color': '#0076cc', 'fill-opacity': 0.2 }
			});
			instance.addLayer({
				id: 'area-outline',
				type: 'line',
				source: 'area',
				paint: { 'line-color': '#0076cc', 'line-width': 2 }
			});
			instance.addLayer({
				id: 'draft-line',
				type: 'line',
				source: 'draft',
				paint: { 'line-color': '#005ea3', 'line-width': 1.5, 'line-dasharray': [2, 1] }
			});
			instance.addLayer({
				id: 'draft-points',
				type: 'circle',
				source: 'draft',
				filter: ['==', ['geometry-type'], 'Point'],
				paint: {
					'circle-radius': 4,
					'circle-color': '#ffffff',
					'circle-stroke-color': '#005ea3',
					'circle-stroke-width': 2
				}
			});
			map = instance;
		});
		instance.on('click', click);
		instance.on('mousemove', (e) => {
			if (mode && points.length) pointer = [e.lngLat.lng, e.lngLat.lat];
		});
		instance.on('dblclick', (e) => {
			if (!mode) return;
			e.preventDefault();
			if (mode === 'polygon') finishPolygon();
		});
		return () => {
			map = null;
			instance.remove();
		};
	};

	// Keep the map in step with the state
	$effect(() => {
		const source = map?.getSource('area') as maplibregl.GeoJSONSource | undefined;
		source?.setData({
			type: 'FeatureCollection',
			features: geometry
				? [{ type: 'Feature', properties: {}, geometry: $state.snapshot(geometry) as StudyAreaGeometry }]
				: []
		});
	});

	$effect(() => {
		const source = map?.getSource('draft') as maplibregl.GeoJSONSource | undefined;
		source?.setData({ type: 'FeatureCollection', features: draft });
	});

	$effect(() => {
		if (map) map.getCanvas().style.cursor = mode ? 'crosshair' : '';
	});

	// move to the area when it is replaced
	let shown = -1;
	$effect(() => {
		if (!map || version === shown) return;
		shown = version;
		if (!geometry) return;
		const [w, s, e, n] = boundsOf(geometry);
		map.fitBounds(
			[
				[w, s],
				[e, n]
			],
			{ padding: 40, maxZoom: 8, duration: 300 }
		);
	});
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && mode && start(null)} />

<div class="toolbar button-row">
	<button
		class={['button secondary', { active: mode === 'rectangle' }]}
		aria-pressed={mode === 'rectangle'}
		onclick={() => start('rectangle')}>Draw rectangle</button
	>
	<button
		class={['button secondary', { active: mode === 'polygon' }]}
		aria-pressed={mode === 'polygon'}
		onclick={() => start('polygon')}>Draw polygon</button
	>
	{#if mode === 'polygon'}
		<button class="button" disabled={points.length < 3} onclick={finishPolygon}>Finish polygon</button>
	{/if}
	{#if geometry}
		<button class="button secondary" onclick={() => (problem = onchange(null) ?? '')}>
			Clear area
		</button>
	{/if}
</div>

<p class="muted small" aria-live="polite">
	{#if mode === 'rectangle'}
		Click one corner, then the opposite one. Press Escape to stop.
	{:else if mode === 'polygon'}
		Click to add points; click the first point, double-click or use the button to finish.
	{:else}
		Draw the area on the map, or give it as a file or text below.
	{/if}
</p>
{#if problem}
	<p class="error-text" role="alert">{problem}</p>
{/if}

<div class="map" {@attach setupMap}></div>

<style>
	.map {
		height: 460px;
		border: 1px solid var(--color-border);
		border-radius: 8px;
		overflow: hidden;
	}

	p {
		margin: 8px 0;
	}
</style>
