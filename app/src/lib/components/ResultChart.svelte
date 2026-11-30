<script lang="ts">
	// The chart of a metric (the basic statistics and the maps have their own components)
	import type { IndicatorId, Row } from '$lib/analysis/types';
	import { categoryBars, horizontalBars, phylumLines, yearBars, yearLine } from '$lib/charts';
	import { int } from '$lib/format';
	import PlotChart from './PlotChart.svelte';
	import StatCards from './StatCards.svelte';

	let {
		id,
		rows,
		cumulativeByPhylum = []
	}: { id: IndicatorId; rows: Row[]; cumulativeByPhylum?: Row[] } = $props();

	const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
	const severalPhyla = $derived(new Set(cumulativeByPhylum.map((r) => r.phylum)).size > 1);
</script>

{#if id === 'records_by_year'}
	<PlotChart options={yearBars(rows, 'date_year', 'n_records', 'Records')} />
{:else if id === 'records_by_month'}
	<PlotChart
		options={categoryBars(rows, 'month', 'n_records', 'Records', (m) => MONTHS[Number(m) - 1])}
	/>
{:else if id === 'cumulative_species'}
	<PlotChart options={yearLine(rows, 'first_year', 'cumulative_species', 'Species')} />
	{#if severalPhyla}
		<h3>Phyla with most species</h3>
		<PlotChart options={phylumLines(cumulativeByPhylum)} />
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

<style>
	h3 {
		font-size: 13px;
		margin: 14px 0 6px;
	}

	.pair {
		display: grid;
		gap: 16px;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
	}
</style>
