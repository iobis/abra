<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import favicon from '$lib/assets/favicon.svg';
	import Footer from '$lib/components/Footer.svelte';
	import IconRail from '$lib/components/IconRail.svelte';
	import { app } from '$lib/state.svelte';

	let { children } = $props();

	onMount(() => {
		void app.loadManifest();
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<div class="shell">
	<header class="topbar">
		<a class="site-title" href={resolve('/')}>OBIS abra</a>
		<span class="muted small">{app.config.name || 'Biodiversity metrics for an area'}</span>
	</header>

	<div class="body">
		<IconRail />
		{@render children()}
	</div>

	<Footer />
</div>

<style>
	.shell {
		display: flex;
		flex-direction: column;
		height: 100vh;
		height: 100dvh;
	}

	.topbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		padding: 0 16px;
		height: 44px;
		flex: 0 0 auto;
		border-bottom: 1px solid var(--color-border);
		background: var(--color-bg-chrome);
	}

	.site-title {
		font-weight: 600;
		color: var(--color-text);
		text-decoration: none;
	}

	.body {
		flex: 1;
		display: flex;
		min-height: 0;
	}
</style>
