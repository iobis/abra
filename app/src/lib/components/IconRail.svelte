<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Icon, { type IconName } from './Icon.svelte';

	const sections = [
		{ route: '/', icon: 'study-area', label: 'Study area' },
		{ route: '/settings', icon: 'settings', label: 'Settings' },
		{ route: '/results', icon: 'analysis', label: 'Results' }
	] as const;

	type Route = '/' | '/settings' | '/results' | '/config' | '/help';

	// the report is a view of the results
	const isActive = (route: Route) =>
		page.route.id === route || (route === '/results' && page.route.id === '/report');
</script>

{#snippet link(route: Route, icon: IconName, label: string)}
	<a
		class={['icon-rail-button', { active: isActive(route) }]}
		href={resolve(route)}
		title={label}
		aria-label={label}
		aria-current={isActive(route) ? 'page' : undefined}
	>
		<Icon name={icon} />
	</a>
{/snippet}

<nav class="icon-rail" aria-label="Primary">
	<div class="group">
		{#each sections as section (section.route)}
			{@render link(section.route, section.icon, section.label)}
		{/each}
	</div>
	<div class="group">
		{@render link('/config', 'file', 'Configuration file')}
		{@render link('/help', 'help', 'Help')}
	</div>
</nav>

<style>
	.icon-rail {
		width: var(--icon-rail-width);
		flex: 0 0 auto;
		background: var(--color-bg-chrome);
		border-right: 1px solid var(--color-border);
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		align-items: center;
		padding: 10px 0;
	}

	.group {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
	}

	.icon-rail-button {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 34px;
		height: 34px;
		border-radius: 6px;
		color: var(--color-text-muted);
		text-decoration: none;
	}

	.icon-rail-button:hover {
		background: var(--color-bg-chrome-hover);
		color: var(--color-text);
	}

	.icon-rail-button.active {
		background: var(--color-bg-active);
		color: var(--color-accent);
	}
</style>
