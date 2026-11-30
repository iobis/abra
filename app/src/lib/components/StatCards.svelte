<script lang="ts">
	let { cards }: { cards: { label: string; value: string; note?: string }[] } = $props();
</script>

<div class="cards">
	{#each cards as card (card.label)}
		<div class="stat">
			<span class="label">{card.label}</span>
			<span class="value">{card.value}</span>
			{#if card.note}<span class="note">{card.note}</span>{/if}
		</div>
	{/each}
</div>

<style>
	.cards {
		display: grid;
		gap: 10px;
		grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
	}

	.stat {
		display: flex;
		flex-direction: column;
		background: var(--color-bg-chrome);
		border-radius: 8px;
		padding: 10px 12px;
	}

	.label,
	.note {
		font-size: 12px;
		color: var(--color-text-muted);
	}

	.value {
		font-size: 22px;
		font-weight: 600;
	}
</style>
