<script lang="ts">
	// Right panel of every page: what will be read, and the button that runs the analysis
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { isTooLarge, MAX_FILES, MAX_ROWS } from '$lib/analysis/data';
	import { int, megabytes } from '$lib/format';
	import { app } from '$lib/state.svelte';
	import ScriptButton from './ScriptButton.svelte';

	const selection = $derived(app.selection);
	const tooLarge = $derived(!!selection && isTooLarge(selection));
	const filters = $derived(
		Object.entries(app.config.filters)
			.filter(([, values]) => values.length)
			.map(([name, values]) => `${name}: ${values.join(', ')}`)
	);
	const canRun = $derived(!!selection?.ids.length && !tooLarge && app.config.indicators.length > 0);

	async function run() {
		if (await app.run()) await goto(resolve('/results'));
	}
</script>

<div class="run">
	{#if app.running}
		<progress value={app.progress?.fraction ?? 0} max="1" aria-label="Progress"></progress>
		<p class="small" role="status">{app.progress?.message}</p>
		<button class="button secondary" onclick={() => app.cancel()}>Cancel</button>
	{:else if tooLarge}
		<div class="too-large" role="status">
			<strong>This area is too large for the browser.</strong>
			<p>
				It needs {int(selection?.ids.length)} files and {int(selection?.rows)} rows; the limits are
				{int(MAX_FILES)} files and {int(MAX_ROWS)} rows.
			</p>
			<p>
				Download this R script and run it on your computer: it downloads the data (up to
				{megabytes(selection?.bytes ?? 0)}) and computes the same metrics. Or choose a smaller area.
			</p>
		</div>
		<ScriptButton />
	{:else}
		<button class="button" onclick={run} disabled={!canRun}>Run analysis</button>
	{/if}
	{#if app.error}
		<p class="error-text" role="alert">{app.error}</p>
	{/if}
</div>

<dl>
	<dt>Study area</dt>
	<dd>{app.config.studyArea ? app.config.studyArea.type : 'none yet'}</dd>

	<dt>Data to read</dt>
	<dd>
		{#if app.manifestError}
			<span class="error-text">{app.manifestError}</span>
		{:else if !app.manifest}
			loading…
		{:else if !selection}
			set a study area
		{:else if !selection.ids.length}
			no data in this area
		{:else}
			{selection.ids.length} file{selection.ids.length > 1 ? 's' : ''},
			{int(selection.rows)} rows, up to {megabytes(selection.bytes)}
		{/if}
	</dd>
	{#if !tooLarge && (selection?.rows ?? 0) > MAX_ROWS / 2}
		<dd class="warning">A large area: it can be slow, or run out of memory.</dd>
	{/if}

	<dt>Cells</dt>
	<dd>H3 resolution {app.config.resolution}</dd>

	<dt>Period</dt>
	<dd>
		{app.config.period.start || app.config.period.end
			? `${app.config.period.start || '…'} to ${app.config.period.end || '…'}`
			: 'all dates'}
	</dd>

	<dt>Depth</dt>
	<dd>
		{app.config.depth.min !== null || app.config.depth.max !== null
			? `${app.config.depth.min ?? '…'} to ${app.config.depth.max ?? '…'} m`
			: 'all depths'}
	</dd>

	<dt>Filters</dt>
	{#each filters as filter (filter)}
		<dd>{filter}</dd>
	{:else}
		<dd>all records</dd>
	{/each}

	<dt>Metrics</dt>
	<dd>{app.config.indicators.length} selected</dd>

	{#if app.manifest}
		<dt>Data prepared on</dt>
		<dd>{app.manifest.generated}</dd>
	{/if}
</dl>

<style>
	.run {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin-bottom: 16px;
	}

	.run p {
		margin: 0;
	}

	progress {
		width: 100%;
		accent-color: var(--color-accent);
	}

	.warning {
		color: var(--color-danger);
	}

	.too-large {
		font-size: 12px;
		padding: 10px 12px;
		border-radius: 6px;
		border: 1px solid var(--color-danger);
		background: var(--color-bg-canvas);
	}

	.too-large p {
		margin-top: 6px;
	}

	dl {
		margin: 0;
		font-size: 12px;
	}

	dt {
		color: var(--color-text-muted);
		margin-top: 10px;
	}

	dd {
		margin: 2px 0 0;
		overflow-wrap: anywhere;
	}
</style>
