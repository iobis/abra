<script lang="ts">
	import iocLogo from '$lib/assets/ioc-logo.svg';
	import obisLogo from '$lib/assets/obis-logo.png';
	import { WARNING } from '$lib/prototype';
</script>

<footer class="app-footer">
	<a class="brand" href="https://obis.org" target="_blank" rel="noopener noreferrer" title="OBIS — Ocean Biodiversity Information System">
		<img src={iocLogo} alt="IOC" class="ioc-logo" />
		<img src={obisLogo} alt="OBIS" class="obis-logo" />
	</a>
	<p class="warning" role="note">{WARNING}</p>
</footer>

<style>
	.app-footer {
		flex: 0 0 auto;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 0 12px;
		min-height: 36px;
		background: var(--color-bg-chrome);
		border-top: 1px solid var(--color-border);
	}

	.warning {
		margin: 0;
		font-size: 12px;
		font-weight: 600;
		color: var(--color-danger);
		text-align: right;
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
