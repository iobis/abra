<script lang="ts">
	// Downloads the R script that runs the current analysis on the user's computer
	import { rScript } from '$lib/analysis/rscript';
	import type { AnalysisConfig } from '$lib/analysis/types';
	import { download, slug } from '$lib/download';
	import { app } from '$lib/state.svelte';

	let { secondary = false }: { secondary?: boolean } = $props();

	function save() {
		if (!app.manifest || !app.selection) return;
		const config = $state.snapshot(app.config) as AnalysisConfig;
		const name = slug(config.name);
		download(
			`${name}.R`,
			rScript(config, app.manifest, app.selection, `${name}-analysis`),
			'text/plain'
		);
	}
</script>

<button
	class={['button', { secondary }]}
	disabled={!app.selection?.ids.length || !app.config.indicators.length}
	onclick={save}
>
	Download R script
</button>
