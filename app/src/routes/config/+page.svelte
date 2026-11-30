<script lang="ts">
	import { defaultConfig, parseConfig, serializeConfig } from '$lib/analysis/config';
	import RunPanel from '$lib/components/RunPanel.svelte';
	import ScriptButton from '$lib/components/ScriptButton.svelte';
	import WorkspaceLayout from '$lib/components/WorkspaceLayout.svelte';
	import { download, slug } from '$lib/download';
	import { app } from '$lib/state.svelte';

	let error = $state('');
	let warnings = $state.raw<string[]>([]);
	let loaded = $state('');

	const current = $derived(serializeConfig(app.config));

	async function upload(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		error = '';
		warnings = [];
		loaded = '';
		try {
			const parsed = parseConfig(await file.text());
			app.replaceConfig(parsed.config);
			warnings = parsed.warnings;
			loaded = file.name;
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		}
		input.value = '';
	}

	function reset() {
		if (!confirm('Clear the study area and all the settings?')) return;
		app.replaceConfig(defaultConfig());
		warnings = [];
		loaded = '';
		error = '';
	}
</script>

<svelte:head>
	<title>Configuration · OBIS abra</title>
</svelte:head>

<WorkspaceLayout sidebarTitle="Configuration" inspectorTitle="Analysis">
	<div class="page">
		<header>
			<h1>Configuration file</h1>
			<p class="muted">
				Nothing is stored by this site. Download the file to keep your study area and settings, and
				upload it to use them again.
			</p>
		</header>

		<section class="card">
			<h2>Upload</h2>
			<label class="field">
				Configuration file (JSON)
				<input type="file" accept=".json,application/json" onchange={upload} />
			</label>
			{#if loaded}<p class="success" role="status">Loaded {loaded}.</p>{/if}
			{#each warnings as warning (warning)}
				<p class="muted small">{warning}</p>
			{/each}
			{#if error}<p class="error-text" role="alert">{error}</p>{/if}
		</section>

		<section class="card">
			<h2>Current configuration</h2>
			<div class="button-row actions">
				<button
					class="button"
					onclick={() =>
						download(`${slug(app.config.name)}-config.json`, current, 'application/json')}
				>
					Download
				</button>
				<ScriptButton secondary />
				<button class="button secondary" onclick={reset}>Reset</button>
			</div>
			<p class="muted small">
				The R script runs the same analysis on your computer, for example for areas too large for the
				browser.
			</p>
			<pre>{current}</pre>
		</section>
	</div>

	{#snippet inspector()}
		<RunPanel />
	{/snippet}
</WorkspaceLayout>

<style>
	.success {
		color: var(--color-success);
		font-size: 13px;
	}

	.actions {
		margin-bottom: 12px;
	}

	pre {
		max-height: 360px;
		overflow: auto;
		margin: 0;
		padding: 10px 12px;
		background: var(--color-bg-chrome);
		border-radius: 6px;
		font-size: 12px;
	}
</style>
