<script lang="ts">
	import { MAX_RESOLUTION, MIN_RESOLUTION } from '$lib/analysis/config';
	import { INDICATORS } from '$lib/analysis/indicators';
	import { INDICATOR_IDS, RANKS, type IndicatorId } from '$lib/analysis/types';
	import RunPanel from '$lib/components/RunPanel.svelte';
	import SidebarNav from '$lib/components/SidebarNav.svelte';
	import WorkspaceLayout from '$lib/components/WorkspaceLayout.svelte';
	import { app } from '$lib/state.svelte';

	// Approximate average area of a cell
	const CELL_SIZE: Record<number, string> = {
		2: '87,000 km²',
		3: '12,000 km²',
		4: '1,800 km²',
		5: '250 km²',
		6: '36 km²',
		7: '5 km²',
		8: '0.7 km²',
		9: '0.1 km²'
	};
	const resolutions = Array.from(
		{ length: MAX_RESOLUTION - MIN_RESOLUTION + 1 },
		(_, i) => i + MIN_RESOLUTION
	);

	// The taxa of the essential ocean variables of the examples of the package
	const presets: { label: string; taxa: Partial<Record<(typeof RANKS)[number], string[]>> }[] = [
		{
			label: 'Fishes',
			taxa: {
				class: ['Teleostei', 'Elasmobranchii', 'Holocephali', 'Chondrostei', 'Cladistii', 'Myxini', 'Petromyzonti']
			}
		},
		{ label: 'Corals', taxa: { class: ['Octocorallia'], order: ['Scleractinia', 'Antipatharia'] } },
		{
			label: 'Seagrass',
			taxa: { family: ['Posidoniaceae', 'Zosteraceae', 'Cymodoceaceae'], genus: ['Halophila'] }
		},
		{ label: 'All taxa', taxa: {} }
	];

	function usePreset(taxa: (typeof presets)[number]['taxa']) {
		for (const rank of RANKS) app.config.filters[rank] = [...(taxa[rank] ?? [])];
		app.config.filters.scientificname = [];
		app.config.filters.taxonid = [];
	}

	const split = (value: string) =>
		value
			.split(/[,;\n]/)
			.map((s) => s.trim())
			.filter(Boolean);
	const valueOf = (event: Event) => (event.currentTarget as HTMLInputElement).value;
	const numberOrNull = (value: string) => (value.trim() === '' ? null : Number(value));

	let bandsError = $state('');
	function setBands(value: string) {
		const breaks = split(value).map(Number);
		const valid =
			breaks.length >= 2 && breaks.every((v, i) => Number.isFinite(v) && (i === 0 || v > breaks[i - 1]));
		bandsError = valid ? '' : 'Give at least two increasing numbers.';
		if (valid) app.config.depthBands = breaks;
	}

	function toggle(id: IndicatorId, selected: boolean) {
		app.config.indicators = INDICATOR_IDS.filter((i) =>
			i === id ? selected : app.config.indicators.includes(i)
		);
	}

	const sections = [
		{ id: 'general', label: 'General' },
		{ id: 'taxa', label: 'Taxa' },
		{ id: 'time-depth', label: 'Period and depth' },
		{ id: 'datasets', label: 'Datasets' },
		{ id: 'metrics', label: 'Metrics' }
	];
</script>

<svelte:head>
	<title>Settings · OBIS abra</title>
</svelte:head>

<WorkspaceLayout sidebarTitle="Settings" inspectorTitle="Analysis">
	{#snippet sidebar()}
		<SidebarNav items={sections} />
	{/snippet}

	<div class="page">
		<header>
			<h1>Settings</h1>
			<p class="muted">Empty fields do not filter anything.</p>
		</header>

		<section class="card" id="general">
			<h2>General</h2>
			<div class="fields">
				<label class="field">
					Name of the analysis
					<input type="text" bind:value={app.config.name} placeholder="Azores fishes" />
				</label>
				<label class="field">
					Cells of the results (H3 resolution)
					<select bind:value={app.config.resolution}>
						{#each resolutions as r (r)}
							<option value={r}>{r} (about {CELL_SIZE[r]})</option>
						{/each}
					</select>
				</label>
			</div>
		</section>

		<section class="card" id="taxa">
			<h2>Taxa</h2>
			<div class="button-row presets">
				<span class="muted small">Examples:</span>
				{#each presets as preset (preset.label)}
					<button class="button secondary" onclick={() => usePreset(preset.taxa)}>{preset.label}</button>
				{/each}
			</div>
			<p class="muted small">
				Names are matched at their rank, as written in OBIS, separated by commas. The records of any
				of the taxa are kept.
			</p>
			<div class="fields">
				{#each RANKS as rank (rank)}
					<label class="field">
						{rank[0].toUpperCase() + rank.slice(1)}
						<input
							type="text"
							value={app.config.filters[rank].join(', ')}
							onchange={(e) => (app.config.filters[rank] = split(valueOf(e)))}
						/>
					</label>
				{/each}
				<label class="field">
					Scientific names (any rank)
					<input
						type="text"
						value={app.config.filters.scientificname.join(', ')}
						onchange={(e) => (app.config.filters.scientificname = split(valueOf(e)))}
					/>
				</label>
				<label class="field">
					AphiaIDs (exact taxon)
					<input
						type="text"
						inputmode="numeric"
						value={app.config.filters.taxonid.join(', ')}
						onchange={(e) =>
							(app.config.filters.taxonid = split(valueOf(e)).map(Number).filter(Number.isInteger))}
					/>
				</label>
			</div>
		</section>

		<section class="card" id="time-depth">
			<h2>Period and depth</h2>
			<div class="fields">
				{#each [['start', 'First month'], ['end', 'Last month']] as const as [key, label] (key)}
					<label class="field">
						{label} (YYYY-MM)
						<input
							type="text"
							pattern={'\\d{4}-(0[1-9]|1[0-2])'}
							placeholder={key === 'start' ? '2000-01' : '2025-12'}
							value={app.config.period[key]}
							onchange={(e) => {
								const input = e.currentTarget;
								const valid = input.value === '' || input.checkValidity();
								if (valid) app.config.period[key] = input.value;
								else input.reportValidity();
							}}
						/>
					</label>
				{/each}
				<label class="field">
					Minimum depth (m)
					<input
						type="number"
						value={app.config.depth.min ?? ''}
						onchange={(e) => (app.config.depth.min = numberOrNull(valueOf(e)))}
					/>
				</label>
				<label class="field">
					Maximum depth (m)
					<input
						type="number"
						value={app.config.depth.max ?? ''}
						onchange={(e) => (app.config.depth.max = numberOrNull(valueOf(e)))}
					/>
				</label>
			</div>
			<p class="muted small">
				Setting a period or a depth also removes the records without a date or a depth.
			</p>
		</section>

		<section class="card" id="datasets">
			<h2>Datasets</h2>
			<div class="fields">
				<label class="field">
					Dataset ids
					<input
						type="text"
						value={app.config.filters.datasetid.join(', ')}
						onchange={(e) => (app.config.filters.datasetid = split(valueOf(e)))}
					/>
				</label>
				<label class="field">
					OBIS node ids
					<input
						type="text"
						value={app.config.filters.nodeid.join(', ')}
						onchange={(e) => (app.config.filters.nodeid = split(valueOf(e)))}
					/>
				</label>
			</div>
		</section>

		<section class="card" id="metrics">
			<h2>Metrics</h2>
			<div class="button-row presets">
				<button class="button secondary" onclick={() => (app.config.indicators = [...INDICATOR_IDS])}>
					Select all
				</button>
				<button class="button secondary" onclick={() => (app.config.indicators = [])}>Select none</button>
			</div>
			<ul class="metrics">
				{#each INDICATORS as indicator (indicator.id)}
					<li>
						<label>
							<input
								type="checkbox"
								checked={app.config.indicators.includes(indicator.id)}
								onchange={(e) => toggle(indicator.id, e.currentTarget.checked)}
							/>
							<span>
								{indicator.label}
								<span class="muted small">{indicator.description}</span>
							</span>
						</label>
					</li>
				{/each}
			</ul>
			<div class="fields">
				<label class="field">
					Rank counted by the information metrics
					<select bind:value={app.config.taxonomicLevel}>
						{#each RANKS as rank (rank)}
							<option value={rank}>{rank}</option>
						{/each}
					</select>
				</label>
				<label class="field">
					Limits of the depth bands (m)
					<input
						type="text"
						value={app.config.depthBands.join(', ')}
						onchange={(e) => setBands(valueOf(e))}
					/>
					{#if bandsError}<span class="error-text">{bandsError}</span>{/if}
				</label>
			</div>
		</section>
	</div>

	{#snippet inspector()}
		<RunPanel />
	{/snippet}
</WorkspaceLayout>

<style>
	.card {
		scroll-margin-top: 16px;
	}

	.presets {
		margin-bottom: 10px;
	}

	.metrics {
		list-style: none;
		padding: 0;
		margin: 0 0 16px;
		display: grid;
		gap: 8px;
	}

	.metrics label {
		display: flex;
		gap: 8px;
		align-items: baseline;
		font-size: 13px;
	}

	.metrics .small {
		display: block;
	}
</style>
