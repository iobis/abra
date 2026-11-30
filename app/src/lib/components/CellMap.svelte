<script lang="ts">
	// Choropleth of the H3 cells of a result
	import { cellToBoundary } from 'h3-js';
	import * as maplibregl from 'maplibre-gl';
	import 'maplibre-gl/dist/maplibre-gl.css';
	import type { Feature, Position } from 'geojson';
	import type { Attachment } from 'svelte/attachments';
	import type { Row } from '$lib/analysis/types';
	import { int } from '$lib/format';
	import { basemap } from '$lib/map';

	let { cells }: { cells: Row[] } = $props();

	// Sequential blue ramp, from low to high values
	const RAMP = ['#cde2fb', '#86b6ef', '#3987e5', '#1c5cab', '#0d366b'];
	const METRICS = [
		{ column: 'n_records', label: 'Records' },
		{ column: 'n_species', label: 'Species' },
		{ column: 'n_datasets', label: 'Datasets' }
	];
	// more cells than this make the map too slow
	const MAX_CELLS = 100_000;

	let metric = $state('n_records');
	let logarithmic = $state(true);
	let map = $state.raw<maplibregl.Map | null>(null);

	const label = $derived(METRICS.find((m) => m.column === metric)!.label);

	const features = $derived(
		cells.slice(0, MAX_CELLS).map<Feature>((row) => {
			const ring: Position[] = cellToBoundary(row.cell as string, true);
			// cells crossing the antimeridian
			const longitudes = ring.map((p) => p[0]);
			if (Math.max(...longitudes) - Math.min(...longitudes) > 180) {
				for (const p of ring) if (p[0] < 0) p[0] += 360;
			}
			return { type: 'Feature', properties: row, geometry: { type: 'Polygon', coordinates: [ring] } };
		})
	);

	const range = $derived.by(() => {
		let min = Infinity;
		let max = -Infinity;
		for (const row of cells) {
			const value = Number(row[metric]);
			if (value < min) min = value;
			if (value > max) max = value;
		}
		return { min: Number.isFinite(min) ? min : 0, max: Number.isFinite(max) ? max : 0 };
	});

	// cells without a value (no species) are left out of the logarithmic scale
	const useLog = $derived(logarithmic && range.max > Math.max(1, range.min));

	const fill = $derived.by<maplibregl.ExpressionSpecification | string>(() => {
		const { min, max } = range;
		if (min === max) return RAMP[2];
		const scale = (v: number) => (useLog ? Math.log10(Math.max(1, v)) : v);
		const [lo, hi] = [scale(min), scale(max)];
		const value: maplibregl.ExpressionSpecification = useLog
			? ['log10', ['max', 1, ['get', metric]]]
			: ['get', metric];
		return [
			'interpolate',
			['linear'],
			value,
			...RAMP.flatMap((color, i) => [lo + (i / (RAMP.length - 1)) * (hi - lo), color])
		] as maplibregl.ExpressionSpecification;
	});

	const setupMap: Attachment<HTMLDivElement> = (container) => {
		const instance = new maplibregl.Map({
			container,
			style: basemap,
			center: [0, 20],
			zoom: 1.2,
			attributionControl: { compact: true }
		});
		instance.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
		instance.dragRotate.disable();
		const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false });
		instance.on('load', () => {
			instance.addSource('cells', {
				type: 'geojson',
				data: { type: 'FeatureCollection', features: [] }
			});
			instance.addLayer({
				id: 'cells-fill',
				type: 'fill',
				source: 'cells',
				paint: { 'fill-color': RAMP[2], 'fill-opacity': 0.85 }
			});
			instance.on('mousemove', 'cells-fill', (e) => {
				const row = e.features?.[0]?.properties;
				if (!row) return;
				instance.getCanvas().style.cursor = 'pointer';
				popup
					.setLngLat(e.lngLat)
					.setText(
						`${row.cell} · Records: ${int(row.n_records)} · Species: ${int(row.n_species)} · Datasets: ${int(row.n_datasets)}`
					)
					.addTo(instance);
			});
			instance.on('mouseleave', 'cells-fill', () => {
				instance.getCanvas().style.cursor = '';
				popup.remove();
			});
			map = instance;
		});
		return () => {
			map = null;
			popup.remove();
			instance.remove();
		};
	};

	$effect(() => {
		if (!map) return;
		(map.getSource('cells') as maplibregl.GeoJSONSource).setData({
			type: 'FeatureCollection',
			features
		});
		const bounds = new maplibregl.LngLatBounds();
		for (const f of features) {
			if (f.geometry.type === 'Polygon') bounds.extend(f.geometry.coordinates[0][0] as [number, number]);
		}
		if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 40, maxZoom: 9, duration: 0 });
	});

	$effect(() => {
		map?.setPaintProperty('cells-fill', 'fill-color', fill);
	});
</script>

<div class="controls">
	<label>
		Show
		<select bind:value={metric}>
			{#each METRICS as m (m.column)}
				<option value={m.column}>{m.label}</option>
			{/each}
		</select>
	</label>
	<label><input type="checkbox" bind:checked={logarithmic} /> Logarithmic colours</label>
</div>

<div class="wrap">
	<div class="map" {@attach setupMap}></div>
	<div class="legend">
		<div class="legend-title">{label}{useLog ? ' (log scale)' : ''}</div>
		<div class="gradient" style:background="linear-gradient(to right, {RAMP.join(', ')})"></div>
		<div class="scale"><span>{int(range.min)}</span><span>{int(range.max)}</span></div>
	</div>
</div>
{#if cells.length > MAX_CELLS}
	<p class="muted small">
		The map shows {int(MAX_CELLS)} of {int(cells.length)} cells. Use a coarser resolution to see all.
	</p>
{/if}

<style>
	.controls {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
		align-items: center;
		margin-bottom: 8px;
		font-size: 13px;
	}

	.wrap {
		position: relative;
	}

	.map {
		height: 440px;
		border: 1px solid var(--color-border);
		border-radius: 8px;
		overflow: hidden;
	}

	.legend {
		position: absolute;
		bottom: 12px;
		left: 12px;
		z-index: 1;
		background: var(--color-bg-canvas);
		border: 1px solid var(--color-border);
		border-radius: 6px;
		padding: 8px 10px;
		font-size: 11px;
		color: var(--color-text-muted);
	}

	.legend-title {
		font-weight: 500;
		margin-bottom: 4px;
		color: var(--color-text);
	}

	.gradient {
		width: 140px;
		height: 8px;
		border-radius: 3px;
	}

	.scale {
		display: flex;
		justify-content: space-between;
		margin-top: 2px;
	}
</style>
