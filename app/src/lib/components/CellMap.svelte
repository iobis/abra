<script lang="ts">
	// Choropleth of the H3 cells of a result
	import * as maplibregl from 'maplibre-gl';
	import 'maplibre-gl/dist/maplibre-gl.css';
	import type { Attachment } from 'svelte/attachments';
	import type { Row } from '$lib/analysis/types';
	import { boundsOfCells, cellColors, cellFeatures, MAX_CELLS, METRICS, RAMP } from '$lib/cells';
	import { int } from '$lib/format';
	import { basemap } from '$lib/map';
	import MapLegend from './MapLegend.svelte';

	let { cells }: { cells: Row[] } = $props();

	let metric = $state('n_records');
	let logarithmic = $state(true);
	let map = $state.raw<maplibregl.Map | null>(null);

	const label = $derived(METRICS.find((m) => m.column === metric)!.label);
	const features = $derived(cellFeatures(cells));
	const colors = $derived(cellColors(cells, metric, logarithmic));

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
		const bounds = boundsOfCells(features);
		if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 40, maxZoom: 9, duration: 0 });
	});

	$effect(() => {
		map?.setPaintProperty('cells-fill', 'fill-color', colors.fill);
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
	<MapLegend {label} min={colors.min} max={colors.max} log={colors.useLog} />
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
</style>
