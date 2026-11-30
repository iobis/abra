<script lang="ts">
	import { resolve } from '$app/paths';
	import { extractGeometry } from '$lib/analysis/area';
	import AreaMap from '$lib/components/AreaMap.svelte';
	import RunPanel from '$lib/components/RunPanel.svelte';
	import WorkspaceLayout from '$lib/components/WorkspaceLayout.svelte';
	import { app } from '$lib/state.svelte';
	import type { StudyAreaGeometry } from '$lib/analysis/types';

	const box = (w: number, s: number, e: number, n: number): StudyAreaGeometry => ({
		type: 'Polygon',
		coordinates: [
			[
				[w, s],
				[e, s],
				[e, n],
				[w, n],
				[w, s]
			]
		]
	});

	const examples = [
		{ label: 'Faial and Pico, Azores', area: box(-29, 38, -28, 39) },
		{ label: 'Belgian coast', area: box(2.2, 51.0, 3.4, 51.9) },
		{ label: 'Gulf of Lion', area: box(3, 42.3, 5.2, 43.7) }
	];

	let text = $state('');
	let textError = $state('');
	let fileError = $state('');

	/** Reads a GeoJSON text into the study area, returning why it failed. */
	function use(source: string): string {
		let json: unknown;
		try {
			json = JSON.parse(source);
		} catch {
			return 'That is not valid JSON.';
		}
		const geometry = extractGeometry(json);
		if (!geometry) return 'No Polygon or MultiPolygon was found.';
		return app.setArea(geometry) ?? '';
	}

	async function readFile(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		fileError = use(await file.text());
		input.value = '';
	}
</script>

<svelte:head>
	<title>Study area · OBIS abra</title>
</svelte:head>

<WorkspaceLayout sidebarTitle="Examples" inspectorTitle="Analysis">
	{#snippet sidebar()}
		{#each examples as example (example.label)}
			<button class="example" onclick={() => app.setArea(example.area)}>{example.label}</button>
		{/each}
	{/snippet}

	<div class="page">
		<header>
			<h1>Study area</h1>
			<p class="muted">
				Where should the metrics be computed? Set the area here, the options in
				<a href={resolve('/settings')}>Settings</a>, or load both from a
				<a href={resolve('/config')}>configuration file</a>.
			</p>
		</header>

		<section class="card">
			<h2>Map</h2>
			<AreaMap
				geometry={app.config.studyArea}
				version={app.areaVersion}
				onchange={(area) => app.setArea(area)}
			/>
		</section>

		<section class="card">
			<h2>GeoJSON</h2>
			<label class="field">
				File with a Polygon or MultiPolygon (WGS 84)
				<input type="file" accept=".geojson,.json,application/geo+json" onchange={readFile} />
			</label>
			{#if fileError}<p class="error-text" role="alert">{fileError}</p>{/if}

			<label class="field paste">
				Or paste it
				<textarea
					rows="4"
					bind:value={text}
					placeholder={'{"type": "Polygon", "coordinates": [[[2.2, 51], [3.4, 51], …]]}'}
				></textarea>
			</label>
			<button class="button secondary" disabled={!text.trim()} onclick={() => (textError = use(text))}>
				Use this area
			</button>
			{#if textError}<p class="error-text" role="alert">{textError}</p>{/if}
		</section>
	</div>

	{#snippet inspector()}
		<RunPanel />
	{/snippet}
</WorkspaceLayout>

<style>
	.example {
		display: block;
		width: 100%;
		text-align: left;
		padding: 8px 10px;
		border: none;
		border-radius: 6px;
		background: transparent;
		font-size: 13px;
		cursor: pointer;
	}

	.example:hover {
		background: var(--color-bg-chrome-hover);
	}

	.paste {
		margin: 14px 0 8px;
	}
</style>
