<script lang="ts">
	import iocLogo from '$lib/assets/ioc-logo.svg';
	import obisLogo from '$lib/assets/obis-logo.png';
</script>

<footer class="app-footer">
	<a class="brand" href="https://obis.org" target="_blank" rel="noopener noreferrer" title="OBIS — Ocean Biodiversity Information System">
		<img src={iocLogo} alt="IOC" class="ioc-logo" />
		<img src={obisLogo} alt="OBIS" class="obis-logo" />
	</a>
</footer>

<style>
	.app-footer {
		flex: 0 0 auto;
		display: flex;
		align-items: center;
		padding: 0 12px;
		height: 36px;
		background: var(--color-bg-chrome);
		border-top: 1px solid var(--color-border);
	}

	.brand {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.ioc-logo {
		height: 20px;
		width: auto;
		display: block;
	}

	.obis-logo {
		height: 15px;
		width: auto;
		display: block;
	}
</style>
