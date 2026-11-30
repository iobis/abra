import { setWorkerUrl, type StyleSpecification } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

// the worker of MapLibre has to be bundled with the app
setWorkerUrl(workerUrl);

/** Basemap with the land and coastlines of the OBIS vector tiles. */
export const basemap: StyleSpecification = {
	version: 8,
	sources: {
		land: {
			type: 'vector',
			tiles: ['https://tiles.obis.org/land_tiles/{z}/{x}/{y}.pbf'],
			minzoom: 0,
			maxzoom: 14,
			attribution: 'OBIS'
		},
		coastlines: {
			type: 'vector',
			tiles: ['https://tiles.obis.org/coastlines_tiles/{z}/{x}/{y}.pbf'],
			minzoom: 0,
			maxzoom: 14
		}
	},
	layers: [
		{ id: 'background', type: 'background', paint: { 'background-color': '#eef1f2' } },
		{
			id: 'land',
			type: 'fill',
			source: 'land',
			'source-layer': 'land',
			paint: { 'fill-color': '#f6f5f2' }
		},
		{
			id: 'coastlines',
			type: 'line',
			source: 'coastlines',
			'source-layer': 'coastlines',
			paint: { 'line-color': '#85817a', 'line-width': 0.5 }
		}
	]
};
