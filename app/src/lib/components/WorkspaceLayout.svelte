<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from './Icon.svelte';

	let {
		sidebarTitle,
		sidebar,
		inspectorTitle = 'Details',
		inspector,
		children
	}: {
		sidebarTitle: string;
		sidebar?: Snippet;
		inspectorTitle?: string;
		inspector?: Snippet;
		children: Snippet;
	} = $props();

	const narrow = window.matchMedia('(max-width: 900px)').matches;
	let sidebarCollapsed = $state(narrow);
	let inspectorOpen = $state(!narrow);
</script>

<div class="workspace-layout">
	{#if sidebar}
		{#if !sidebarCollapsed}
			<aside class="sidebar">
				<div class="sidebar-header">
					<span>{sidebarTitle}</span>
					<button
						class="icon-button"
						onclick={() => (sidebarCollapsed = true)}
						aria-label="Collapse sidebar"
						title="Collapse sidebar"
					>
						<Icon name="chevron-left" size={14} />
					</button>
				</div>
				<div class="sidebar-content">
					{@render sidebar()}
				</div>
			</aside>
		{:else}
			<button
				class="sidebar-expand-handle"
				onclick={() => (sidebarCollapsed = false)}
				aria-label="Expand sidebar"
				title="Expand sidebar"
			>
				<Icon name="chevron-right" size={14} />
			</button>
		{/if}
	{/if}

	<main class="workspace">
		{@render children()}
	</main>

	{#if inspector}
		{#if inspectorOpen}
			<aside class="inspector">
				<div class="inspector-header">
					<span>{inspectorTitle}</span>
					<button
						class="icon-button"
						onclick={() => (inspectorOpen = false)}
						aria-label="Close inspector panel"
						title="Close inspector panel"
					>
						<Icon name="chevron-right" size={14} />
					</button>
				</div>
				<div class="inspector-content">
					{@render inspector()}
				</div>
			</aside>
		{:else}
			<button
				class="inspector-expand-handle"
				onclick={() => (inspectorOpen = true)}
				aria-label="Open inspector panel"
				title="Open inspector panel"
			>
				<Icon name="panel-right" size={16} />
			</button>
		{/if}
	{/if}
</div>

<style>
	.workspace-layout {
		flex: 1;
		display: flex;
		min-width: 0;
		min-height: 0;
	}

	.sidebar {
		width: var(--sidebar-width);
		flex: 0 0 auto;
		background: var(--color-bg-chrome);
		border-right: 1px solid var(--color-border);
		display: flex;
		flex-direction: column;
		min-height: 0;
	}

	.sidebar-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 12px 14px;
		font-size: 12px;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--color-text-muted);
		border-bottom: 1px solid var(--color-border);
	}

	.sidebar-content {
		flex: 1;
		overflow-y: auto;
		padding: 8px;
	}

	.sidebar-expand-handle,
	.inspector-expand-handle {
		flex: 0 0 auto;
		width: 22px;
		align-self: stretch;
		display: flex;
		align-items: flex-start;
		justify-content: center;
		padding-top: 12px;
		background: var(--color-bg-chrome);
		border: none;
		border-right: 1px solid var(--color-border);
		color: var(--color-text-faint);
		cursor: pointer;
	}

	.inspector-expand-handle {
		border-right: none;
		border-left: 1px solid var(--color-border);
	}

	.sidebar-expand-handle:hover,
	.inspector-expand-handle:hover {
		color: var(--color-text-muted);
		background: var(--color-bg-chrome-hover);
	}

	.workspace {
		flex: 1;
		min-width: 0;
		overflow-y: auto;
		background: var(--color-bg-canvas);
		position: relative;
		scroll-behavior: smooth;
	}

	.inspector {
		width: var(--inspector-width);
		flex: 0 0 auto;
		background: var(--color-bg-chrome);
		border-left: 1px solid var(--color-border);
		display: flex;
		flex-direction: column;
		min-height: 0;
	}

	.inspector-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 12px 14px;
		font-size: 12px;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--color-text-muted);
		border-bottom: 1px solid var(--color-border);
	}

	.inspector-header .icon-button {
		transform: rotate(180deg);
	}

	.inspector-content {
		flex: 1;
		overflow-y: auto;
		padding: 12px 14px;
	}

	.icon-button {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 22px;
		height: 22px;
		border-radius: 4px;
		border: none;
		background: transparent;
		color: var(--color-text-faint);
		cursor: pointer;
	}

	.icon-button:hover {
		background: var(--color-bg-chrome-hover);
		color: var(--color-text);
	}
</style>
