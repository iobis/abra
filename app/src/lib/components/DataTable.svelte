<script lang="ts">
	import type { Row } from '$lib/analysis/types';

	let {
		rows,
		only,
		limit = 200,
		print = false
	}: {
		rows: Row[];
		/** The columns to show (default: all). */
		only?: string[];
		/** The number of rows shown. */
		limit?: number;
		/** For the report: no scrolling, and long texts wrap. */
		print?: boolean;
	} = $props();

	const columns = $derived(only ?? (rows.length ? Object.keys(rows[0]) : []));

	// years are written without a thousands separator
	function show(column: string, value: Row[string]) {
		if (value === null) return '';
		if (typeof value !== 'number' || /year|aphiaid|^month$/.test(column)) return String(value);
		return value.toLocaleString('en', { maximumFractionDigits: 3 });
	}
</script>

<div class={['table-wrap', { print }]}>
	<table>
		<thead>
			<tr>
				{#each columns as column (column)}
					<!-- in the report, names with spaces can be written on two lines -->
					<th>{print ? column.replaceAll('_', ' ') : column}</th>
				{/each}
			</tr>
		</thead>
		<tbody>
			{#each rows.slice(0, limit) as row, i (i)}
				<tr>
					{#each columns as column (column)}
						<td class={{ number: typeof row[column] === 'number' }}>{show(column, row[column])}</td>
					{/each}
				</tr>
			{/each}
		</tbody>
	</table>
</div>
{#if rows.length > limit}
	<p class="muted small">
		Showing {limit} of {rows.length.toLocaleString('en')} rows. Export the CSV for the rest.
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

	.print {
		max-height: none;
		overflow: visible;
		border: none;
	}

	.print table {
		font-size: 10px;
	}

	.print th,
	.print td {
		position: static;
		padding: 3px 6px;
		white-space: normal;
		overflow-wrap: break-word;
	}

	/* numbers are never split */
	.print td.number {
		white-space: nowrap;
	}

	.print th {
		vertical-align: bottom;
	}

	.print tr {
		break-inside: avoid;
	}
</style>
