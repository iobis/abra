<script lang="ts">
	import { resolve } from '$app/paths';
	import { indicatorById, INDICATORS } from '$lib/analysis/indicators';
	import type { IndicatorId, Row } from '$lib/analysis/types';
	import CellMap from '$lib/components/CellMap.svelte';
	import DataTable from '$lib/components/DataTable.svelte';
	import PlotChart from '$lib/components/PlotChart.svelte';
	import ResultBlock from '$lib/components/ResultBlock.svelte';
	import RunPanel from '$lib/components/RunPanel.svelte';
	import SidebarNav from '$lib/components/SidebarNav.svelte';
	import StatCards from '$lib/components/StatCards.svelte';
	import WorkspaceLayout from '$lib/components/WorkspaceLayout.svelte';
	import {
		categoryBars,
		horizontalBars,
		phylumLines,
		yearBars,
		yearLine
	} from '$lib/charts';
	import { serializeConfig } from '$lib/analysis/config';
	import { download, slug, toCsv } from '$lib/download';
	import { int } from '$lib/format';
	import { app } from '$lib/state.svelte';

	const result = $derived(app.result);
	const filename = $derived(slug(result?.config.name ?? ''));
	const computed = $derived(INDICATORS.filter((i) => result?.tables[i.id]));
	const changed = $derived(
		!!result && serializeConfig(result.config) !== serializeConfig(app.config)
	);

	const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

	function statCards(s: Row) {
		return [
			{ label: 'Records', value: int(s.n_records) },
			{ label: 'Species', value: int(s.n_species) },
			{ label: 'Genera', value: int(s.n_genus) },
			{ label: 'Families', value: int(s.n_family) },
			{ label: 'Orders', value: int(s.n_order) },
			{ label: 'Classes', value: int(s.n_class) },
			{ label: 'Phyla', value: int(s.n_phylum) },
			{ label: 'Datasets', value: int(s.n_datasets) },
			{ label: 'Years', value: s.min_year ? `${s.min_year}–${s.max_year}` : '–' },
			{
				label: 'Threatened species',
				value: int(Number(s.n_species_cr) + Number(s.n_species_en) + Number(s.n_species_vu)),
				note: `CR ${s.n_species_cr} · EN ${s.n_species_en} · VU ${s.n_species_vu}`
			},
			{ label: 'Species with one record', value: int(s.n_species_single_record) },
			{ label: 'Not seen since 1950', value: int(s.n_species_not_seen_since_1950) }
		];
	}
</script>

<svelte:head>
	<title>Results · OBIS abra</title>
</svelte:head>

{#snippet chart(id: IndicatorId, rows: Row[])}
	{#if id === 'records_by_year'}
		<PlotChart options={yearBars(rows, 'date_year', 'n_records', 'Records')} />
	{:else if id === 'records_by_month'}
		<PlotChart
			options={categoryBars(rows, 'month', 'n_records', 'Records', (m) => MONTHS[Number(m) - 1])}
		/>
	{:else if id === 'cumulative_species'}
		<PlotChart options={yearLine(rows, 'first_year', 'cumulative_species', 'Species')} />
		{#if new Set(result?.cumulativeByPhylum.map((r) => r.phylum)).size > 1}
			<h3>Phyla with most species</h3>
			<PlotChart options={phylumLines(result!.cumulativeByPhylum)} />
		{/if}
	{:else if id === 'taxon_level'}
		<PlotChart options={horizontalBars(rows, 'higher_level', 'total', 'Taxa')} />
	{:else if id === 'depth_coverage'}
		<PlotChart options={horizontalBars(rows, 'depth_coverage', 'total', 'Records')} />
	{:else if id === 'depth_bands'}
		<div class="pair">
			<div>
				<h3>Species by depth band (m)</h3>
				<PlotChart options={categoryBars(rows, 'depth_band', 'n_species', 'Species')} />
			</div>
			<div>
				<h3>Records by depth band (m)</h3>
				<PlotChart options={categoryBars(rows, 'depth_band', 'n_records', 'Records')} />
			</div>
		</div>
	{:else if id === 'datasets_by_extension'}
		<PlotChart options={horizontalBars(rows, 'type', 'total', 'Datasets')} />
	{:else if id === 'cell_histogram'}
		<h3>Cells by number of records (up to)</h3>
		<PlotChart options={categoryBars(rows, 'bin', 'cells', 'Cells')} />
	{:else if id === 'cell_evenness'}
		<StatCards
			cards={[
				{
					label: "Pielou's evenness",
					value: rows[0].shannon_entropy === null ? '–' : String(rows[0].shannon_entropy)
				},
				{ label: 'Cells with records', value: int(rows[0].n_cells) }
			]}
		/>
	{:else if id === 'published_by_year'}
		<div class="pair">
			<div>
				<h3>Datasets published, cumulative</h3>
				<PlotChart options={yearLine(rows, 'year', 'cumulative_datasets', 'Datasets')} />
			</div>
			<div>
				<h3>Records of the datasets of each year</h3>
				<PlotChart options={yearBars(rows, 'year', 'n_records', 'Records')} />
			</div>
		</div>
	{:else if id === 'year_information' || id === 'publication_information'}
		<h3>Unique combinations by {id === 'year_information' ? 'observation' : 'publication'} year</h3>
		<PlotChart options={yearBars(rows, 'year', 'i_p', 'Combinations')} />
		<h3>Spatial unevenness (coefficient of variation across cells)</h3>
		<PlotChart
			options={yearLine(
				rows.filter((r) => r.cv !== null),
				'year',
				'cv',
				'CV'
			)}
		/>
	{/if}
{/snippet}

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
				<button
					class="button secondary"
					onclick={() =>
						download(`${filename}-config.json`, serializeConfig(result.config), 'application/json')}
				>
					Download the configuration of these results
				</button>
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
								{@render chart(indicator.id, rows)}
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
	h3 {
		font-size: 13px;
		margin: 14px 0 6px;
	}

	.pair {
		display: grid;
		gap: 16px;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr));
	}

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
