<script lang="ts">
	// A map of the cells as an image, which prints reliably (unlike an interactive map)
	import * as maplibregl from 'maplibre-gl';
	import 'maplibre-gl/dist/maplibre-gl.css';
	import type { Attachment } from 'svelte/attachments';
	import type { Row } from '$lib/analysis/types';
	import { boundsOfCells, cellColors, cellFeatures, METRICS } from '$lib/cells';
	import { basemap } from '$lib/map';
	import MapLegend from './MapLegend.svelte';

	let { cells, metric, onready }: { cells: Row[]; metric: string; onready: () => void } = $props();

	// the basemap is given this long to load before the picture is taken
	const WAIT = 15_000;

	let image = $state('');

	const label = $derived(METRICS.find((m) => m.column === metric)!.label);
	const colors = $derived(cellColors(cells, metric, true));

	const draw: Attachment<HTMLDivElement> = (container) => {
		const features = cellFeatures(cells);
		const map = new maplibregl.Map({
			container,
			style: basemap,
			interactive: false,
			attributionControl: false,
			fadeDuration: 0,
			// more pixels than on screen, to print sharply
			pixelRatio: 2,
			// needed to read the picture from the canvas
			canvasContextAttributes: { preserveDrawingBuffer: true }
		});
		let done = false;
		const capture = () => {
			if (done) return;
			done = true;
			image = map.getCanvas().toDataURL('image/png');
			onready();
		};
		let timer: ReturnType<typeof setTimeout>;
		map.once('style.load', () => {
			map.addSource('cells', { type: 'geojson', data: { type: 'FeatureCollection', features } });
			map.addLayer({
				id: 'cells-fill',
				type: 'fill',
				source: 'cells',
				paint: { 'fill-color': colors.fill, 'fill-opacity': 0.85 }
			});
			map.fitBounds(boundsOfCells(features), { padding: 30, maxZoom: 9, duration: 0 });
			map.once('idle', capture);
			timer = setTimeout(capture, WAIT);
		});
		return () => {
			clearTimeout(timer);
			map.remove();
		};
	};
</script>

<figure>
	<figcaption>{label} by cell</figcaption>
	<div class="frame">
		{#if image}
			<img src={image} alt="Map of the {label.toLowerCase()} by cell" />
		{:else}
			<div class="map" {@attach draw}></div>
		{/if}
		<MapLegend {label} min={colors.min} max={colors.max} log={colors.useLog} />
	</div>
</figure>

<style>
	figure {
		break-inside: avoid;
		margin: 0 0 14px;
	}

	figcaption {
		font-size: 13px;
		font-weight: 600;
		margin-bottom: 6px;
	}

	.frame {
		position: relative;
		height: 320px;
		border: 1px solid var(--color-border);
		border-radius: 8px;
		overflow: hidden;
	}

	.map,
	img {
		display: block;
		width: 100%;
		height: 100%;
	}

	img {
		object-fit: cover;
	}
</style>
