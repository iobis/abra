<script lang="ts">
	// Links to the sections of the current page, in the left sidebar
	let { items }: { items: { id: string; label: string; group?: string }[] } = $props();

	function show(id: string) {
		document.getElementById(id)?.scrollIntoView();
	}
</script>

{#each items as item, i (item.id)}
	{#if item.group && item.group !== items[i - 1]?.group}
		<div class="group">{item.group}</div>
	{/if}
	<button class="item" onclick={() => show(item.id)}>{item.label}</button>
{/each}

<style>
	.group {
		padding: 10px 10px 2px;
		font-size: 11px;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--color-text-faint);
	}

	.item {
		display: block;
		width: 100%;
		text-align: left;
		padding: 6px 10px;
		border: none;
		border-radius: 6px;
		background: transparent;
		font-size: 13px;
		cursor: pointer;
	}

	.item:hover {
		background: var(--color-bg-chrome-hover);
	}
</style>
