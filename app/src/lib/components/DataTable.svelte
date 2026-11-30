<script lang="ts">
	import type { Row } from '$lib/analysis/types';

	let { rows }: { rows: Row[] } = $props();

	const LIMIT = 200;
	const columns = $derived(rows.length ? Object.keys(rows[0]) : []);

	// years are written without a thousands separator
	function show(column: string, value: Row[string]) {
		if (value === null) return '';
		if (typeof value !== 'number' || /year|aphiaid|^month$/.test(column)) return String(value);
		return value.toLocaleString('en', { maximumFractionDigits: 3 });
	}
</script>

<div class="table-wrap">
	<table>
		<thead>
			<tr>
				{#each columns as column (column)}
					<th>{column}</th>
				{/each}
			</tr>
		</thead>
		<tbody>
			{#each rows.slice(0, LIMIT) as row, i (i)}
				<tr>
					{#each columns as column (column)}
						<td>{show(column, row[column])}</td>
					{/each}
				</tr>
			{/each}
		</tbody>
	</table>
</div>
{#if rows.length > LIMIT}
	<p class="muted small">
		Showing {LIMIT} of {rows.length.toLocaleString('en')} rows. Export the CSV for the rest.
	</p>
{/if}

<style>
	.table-wrap {
		max-height: 320px;
		overflow: auto;
		border: 1px solid var(--color-border);
		border-radius: 8px;
	}

	table {
		border-collapse: collapse;
		width: 100%;
		font-size: 12px;
	}

	th,
	td {
		text-align: left;
		padding: 6px 10px;
		border-bottom: 1px solid var(--color-border);
		white-space: nowrap;
		font-family: var(--font-mono);
	}

	th {
		position: sticky;
		top: 0;
		background: var(--color-bg-chrome);
	}
</style>
