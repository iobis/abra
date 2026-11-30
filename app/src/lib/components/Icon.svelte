<script lang="ts" module>
	export type IconName =
		| 'study-area'
		| 'settings'
		| 'analysis'
		| 'file'
		| 'help'
		| 'chevron-left'
		| 'chevron-right'
		| 'panel-right';
</script>

<script lang="ts">
	let { name, size = 18 }: { name: IconName; size?: number } = $props();
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="1.75"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	{#if name === 'study-area'}
		<path d="M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3V7z" />
		<path d="M9 4v13" />
		<path d="M15 7v13" />
	{:else if name === 'settings'}
		<path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h8M16 18h4" />
		<circle cx="16" cy="6" r="2" />
		<circle cx="8" cy="12" r="2" />
		<circle cx="14" cy="18" r="2" />
	{:else if name === 'analysis'}
		<path d="M4 20V10" />
		<path d="M11 20V4" />
		<path d="M18 20v-7" />
		<path d="M3 20h18" />
	{:else if name === 'file'}
		<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5z" />
		<path d="M14 3v5h5M9 13h6M9 17h6" />
	{:else if name === 'help'}
		<circle cx="12" cy="12" r="9" />
		<path d="M9.2 9.2a2.8 2.8 0 0 1 5.5.9c0 1.9-2.7 2.5-2.7 4" />
		<path d="M12 17.5h.01" />
	{:else if name === 'chevron-left'}
		<path d="M15 18l-6-6 6-6" />
	{:else if name === 'chevron-right'}
		<path d="M9 18l6-6-6-6" />
	{:else if name === 'panel-right'}
		<rect x="3" y="4" width="18" height="16" rx="2" />
		<path d="M15 4v16" />
	{/if}
</svg>
