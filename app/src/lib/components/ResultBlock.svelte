<script lang="ts">
	// A metric of the results: title, export button, chart and table
	import type { Snippet } from 'svelte';
	import type { Indicator } from '$lib/analysis/indicators';
	import type { Row } from '$lib/analysis/types';
	import { download, toCsv } from '$lib/download';
	import DataTable from './DataTable.svelte';

	let {
		indicator,
		rows,
		filename,
		table = 'closed',
		children
	}: {
		indicator: Indicator;
		rows: Row[];
		filename: string;
		/** `open` shows the table, `closed` hides it behind a button. */
		table?: 'open' | 'closed';
		children?: Snippet;
	} = $props();
</script>

<section class="block" id={indicator.id}>
	<div class="block-header">
		<div>
			<h2>{indicator.label}</h2>
			<p class="muted">{indicator.description}</p>
		</div>
		<button
			class="button secondary"
			disabled={!rows.length}
			onclick={() => download(`${filename}-${indicator.id}.csv`, toCsv(rows), 'text/csv')}
		>
			Export CSV
		</button>
	</div>

	{#if !rows.length}
		<p class="muted">No rows.</p>
	{:else}
		{@render children?.()}
		<details open={table === 'open'}>
			<summary class="muted small">Table</summary>
			<DataTable {rows} />
		</details>
	{/if}
</section>

<style>
	.block {
		border: 1px solid var(--color-border);
		border-radius: 8px;
		padding: 16px 18px;
		margin-bottom: 20px;
		scroll-margin-top: 16px;
	}

	.block-header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 12px;
	}

	.block-header button {
		flex-shrink: 0;
	}

	h2 {
		font-size: 15px;
		margin: 0 0 2px;
	}

	p {
		margin: 0;
		font-size: 13px;
	}

	summary {
		cursor: pointer;
		margin: 8px 0 6px;
	}
</style>
