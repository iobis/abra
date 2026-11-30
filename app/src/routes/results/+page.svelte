<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { INDICATORS } from '$lib/analysis/indicators';
	import { serializeConfig } from '$lib/analysis/config';
	import CellMap from '$lib/components/CellMap.svelte';
	import DataTable from '$lib/components/DataTable.svelte';
	import ResultBlock from '$lib/components/ResultBlock.svelte';
	import ResultChart from '$lib/components/ResultChart.svelte';
	import RunPanel from '$lib/components/RunPanel.svelte';
	import SidebarNav from '$lib/components/SidebarNav.svelte';
	import StatCards from '$lib/components/StatCards.svelte';
	import WorkspaceLayout from '$lib/components/WorkspaceLayout.svelte';
	import { download, slug, toCsv } from '$lib/download';
	import { int } from '$lib/format';
	import { app } from '$lib/state.svelte';
	import { statCards } from '$lib/stats';

	const result = $derived(app.result);
	const filename = $derived(slug(result?.config.name ?? ''));
	const computed = $derived(INDICATORS.filter((i) => result?.tables[i.id]));
	const changed = $derived(
		!!result && serializeConfig(result.config) !== serializeConfig(app.config)
	);
</script>

<svelte:head>
	<title>Results · OBIS abra</title>
</svelte:head>

<WorkspaceLayout sidebarTitle="Metrics" inspectorTitle="Analysis">
	{#snippet sidebar()}
		{#if computed.length}
			<SidebarNav items={computed} />
		{:else}
			<p class="muted small empty">Run an analysis to see its metrics.</p>
		{/if}
	{/snippet}

	<div class="page">
		{#if !result}
			<header>
				<h1>Results</h1>
				<p class="muted">
					Nothing yet. Set a <a href={resolve('/')}>study area</a> or load a
					<a href={resolve('/config')}>configuration file</a>, then run the analysis.
				</p>
			</header>
		{:else}
			<header>
				<h1>{result.config.name || 'Results'}</h1>
				<p class="muted small">
					{int(result.nRecords)} records · read from {result.files} file{result.files > 1 ? 's' : ''}
					in {result.seconds.toFixed(0)} s · H3 resolution {result.config.resolution} · data prepared
					on {result.dataDate}
				</p>
				<div class="button-row">
					<button
						class="button"
						disabled={result.nRecords === 0}
						onclick={() => goto(resolve('/report'))}
					>
						Create PDF report
					</button>
					<button
						class="button secondary"
						onclick={() =>
							download(`${filename}-config.json`, serializeConfig(result.config), 'application/json')}
					>
						Download the configuration of these results
					</button>
				</div>
			</header>

			{#if changed}
				<p class="notice">The settings changed since these results were computed.</p>
			{/if}
			{#each result.warnings as warning (warning)}
				<p class="notice">{warning}</p>
			{/each}

			{#if result.nRecords === 0}
				<p class="notice">
					No record matches these settings. Check the names of the taxa and the filters.
				</p>
			{:else}
				{#key result}
					{#each computed as indicator (indicator.id)}
						{@const rows = result.tables[indicator.id]!}
						{#if indicator.id === 'basic_stats'}
							<ResultBlock {indicator} {rows} {filename}>
								<StatCards cards={statCards(rows[0])} />
							</ResultBlock>
						{:else if indicator.id === 'records_by_cell'}
							<ResultBlock {indicator} {rows} {filename}>
								<CellMap cells={rows} />
							</ResultBlock>
						{:else if indicator.id === 'species_list'}
							<ResultBlock {indicator} {rows} {filename} table="open" />
						{:else}
							<ResultBlock {indicator} {rows} {filename}>
								<ResultChart
									id={indicator.id}
									{rows}
									cumulativeByPhylum={result.cumulativeByPhylum}
								/>
							</ResultBlock>
						{/if}
					{/each}

					{#if result.datasets.length}
						<section class="card">
							<h2>Datasets in these results</h2>
							<DataTable rows={result.datasets} />
							<button
								class="button secondary export"
								onclick={() =>
									download(`${filename}-datasets.csv`, toCsv(result.datasets), 'text/csv')}
							>
								Export CSV
							</button>
						</section>
					{/if}
				{/key}

				<p class="muted small">
					The area is applied to the centre of H3 cells of resolution 9, cells of the results are
					their parents, and dates are precise to the month, so numbers can differ slightly from
					those computed from the full OBIS export. Dropped records and absences are not counted.
				</p>
			{/if}
		{/if}
	</div>

	{#snippet inspector()}
		<RunPanel />
	{/snippet}
</WorkspaceLayout>

<style>
	.notice {
		border-radius: 6px;
		padding: 8px 12px;
		font-size: 13px;
		background: color-mix(in srgb, var(--color-danger) 12%, transparent);
		color: var(--color-danger);
	}

	.export {
		margin-top: 10px;
	}

	.empty {
		padding: 0 6px;
	}
</style>
