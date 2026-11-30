<script lang="ts">
	// The results as a document, saved as PDF with the print dialog of the browser
	import { SvelteSet } from 'svelte/reactivity';
	import { resolve } from '$app/paths';
	import { boundsOf } from '$lib/analysis/area';
	import { INDICATORS } from '$lib/analysis/indicators';
	import type { AnalysisConfig, IndicatorId } from '$lib/analysis/types';
	import DataTable from '$lib/components/DataTable.svelte';
	import ReportMap from '$lib/components/ReportMap.svelte';
	import ResultChart from '$lib/components/ResultChart.svelte';
	import StatCards from '$lib/components/StatCards.svelte';
	import { int } from '$lib/format';
	import { WARNING } from '$lib/prototype';
	import { app } from '$lib/state.svelte';
	import { statCards } from '$lib/stats';

	// metrics whose table is short enough to be written below the chart
	const WITH_TABLE: IndicatorId[] = [
		'taxon_level',
		'depth_coverage',
		'depth_bands',
		'datasets_by_extension',
		'cell_histogram'
	];
	const SPECIES = 50;
	const DATASETS = 30;
	const MAPS = ['n_records', 'n_species'];

	const result = $derived(app.result);
	const computed = $derived(INDICATORS.filter((i) => result?.tables[i.id]));
	const mapsReady = new SvelteSet<string>();
	const ready = $derived(!result?.tables.records_by_cell?.length || mapsReady.size === MAPS.length);
	const today = new Date().toLocaleDateString('en-CA');

	function settings(config: AnalysisConfig): [string, string][] {
		const box = config.studyArea ? boundsOf(config.studyArea).map((v) => +v.toFixed(3)) : null;
		const filters = Object.entries(config.filters)
			.filter(([, values]) => values.length)
			.map(([name, values]) => `${name}: ${values.join(', ')}`);
		const { period, depth } = config;
		return [
			[
				'Study area',
				box ? `${config.studyArea!.type}, longitude ${box[0]} to ${box[2]}, latitude ${box[1]} to ${box[3]}` : '–'
			],
			['Cells', `H3 resolution ${config.resolution}`],
			['Period', period.start || period.end ? `${period.start || '…'} to ${period.end || '…'}` : 'all dates'],
			[
				'Depth',
				depth.min !== null || depth.max !== null ? `${depth.min ?? '…'} to ${depth.max ?? '…'} m` : 'all depths'
			],
			['Filters', filters.join('; ') || 'all records'],
			['Rank of the information metrics', config.taxonomicLevel],
			['Depth bands (m)', config.depthBands.join(', ')]
		];
	}
</script>

<svelte:head>
	<!-- the title is the name proposed for the PDF file -->
	<title>{result?.config.name || 'abra'} report {today}</title>
</svelte:head>

<div class="report-scroll">
	<div class="toolbar no-print">
		<a class="button secondary" href={resolve('/results')}>Back to results</a>
		{#if result}
			<button class="button" disabled={!ready} onclick={() => window.print()}>
				{ready ? 'Save as PDF' : 'Preparing maps…'}
			</button>
			<span class="muted small">In the dialog that opens, choose “Save as PDF” as the printer.</span>
		{/if}
	</div>

	<article class="report">
		{#if !result}
			<p class="muted">
				There are no results to report. <a href={resolve('/')}>Set a study area</a> and run an
				analysis first.
			</p>
		{:else}
			<header>
				<p class="brand">OBIS abra · prototype</p>
				<h1>{result.config.name || 'Analysis report'}</h1>
				<p class="warning">{WARNING}</p>
				<p class="muted small">
					{int(result.nRecords)} records · report created on {today} · data prepared on
					{result.dataDate}
				</p>
			</header>

			<section>
				<h2>Settings</h2>
				<dl>
					{#each settings(result.config) as [name, value] (name)}
						<dt>{name}</dt>
						<dd>{value}</dd>
					{/each}
				</dl>
			</section>

			{#each result.warnings as warning (warning)}
				<p class="warning">{warning}</p>
			{/each}

			{#each computed as indicator (indicator.id)}
				{@const rows = result.tables[indicator.id]!}
				<section class={{ keep: indicator.id !== 'species_list' }}>
					<h2>{indicator.label}</h2>
					<p class="muted small">{indicator.description}</p>
					{#if !rows.length}
						<p class="muted small">No rows.</p>
					{:else if indicator.id === 'basic_stats'}
						<StatCards cards={statCards(rows[0])} />
					{:else if indicator.id === 'records_by_cell'}
						{#each MAPS as metric (metric)}
							<ReportMap cells={rows} {metric} onready={() => mapsReady.add(metric)} />
						{/each}
					{:else if indicator.id === 'species_list'}
						<DataTable
							{rows}
							only={[
								'species',
								'genus',
								'family',
								'order',
								'redlist_category',
								'n_records',
								'n_datasets',
								'first_year',
								'last_year'
							]}
							limit={SPECIES}
							print
						/>
					{:else}
						<ResultChart id={indicator.id} {rows} cumulativeByPhylum={result.cumulativeByPhylum} />
						{#if WITH_TABLE.includes(indicator.id)}
							<DataTable {rows} print />
						{/if}
					{/if}
				</section>
			{/each}

			{#if result.datasets.length}
				<section>
					<h2>Datasets in these results</h2>
					<DataTable
						rows={result.datasets}
						only={['title', 'dataset_id', 'pub_year', 'n_records', 'n_species']}
						limit={DATASETS}
						print
					/>
				</section>
			{/if}

			<footer>
				<p class="muted small">
					The area is applied to the centre of H3 cells of resolution 9, cells of the results are
					their parents, and dates are precise to the month, so numbers can differ slightly from
					those computed from the full OBIS export. Dropped records and absences are not counted.
					The complete tables can be exported as CSV from the results page.
				</p>
				<p class="warning">{WARNING}</p>
			</footer>
		{/if}
	</article>
</div>

<style>
	.report-scroll {
		flex: 1;
		min-width: 0;
		overflow: auto;
		background: var(--color-bg-chrome);
	}

	.toolbar {
		position: sticky;
		top: 0;
		z-index: 2;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
		padding: 10px 24px;
		background: var(--color-bg-chrome);
		border-bottom: 1px solid var(--color-border);
	}

	/* the width of an A4 page without its margins, so charts print as shown */
	.report {
		width: 700px;
		margin: 20px auto;
		padding: 28px 10px;
		background: var(--color-bg-canvas);
		border: 1px solid var(--color-border);
		box-sizing: content-box;
	}

	.report > :global(*) {
		margin-left: 10px;
		margin-right: 10px;
	}

	.brand {
		margin: 0;
		font-size: 11px;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--color-text-muted);
	}

	h1 {
		font-size: 22px;
		margin: 4px 0;
	}

	h2 {
		font-size: 15px;
		margin: 0 0 4px;
		break-after: avoid;
	}

	section {
		margin-top: 20px;
		padding-top: 14px;
		border-top: 1px solid var(--color-border);
	}

	section > p {
		margin: 0 0 10px;
	}

	.keep {
		break-inside: avoid;
	}

	.warning {
		font-size: 13px;
		font-weight: 600;
		color: var(--color-danger);
	}

	dl {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: 3px 16px;
		margin: 0;
		font-size: 12px;
	}

	dt {
		color: var(--color-text-muted);
	}

	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}

	footer {
		break-inside: avoid;
		margin-top: 24px;
		border-top: 1px solid var(--color-border);
	}

	@media print {
		.report-scroll {
			overflow: visible;
			background: none;
		}

		.report {
			margin: 0 auto;
			padding: 0;
			border: none;
		}
	}
</style>
