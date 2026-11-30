<script lang="ts">
	import { RAMP } from '$lib/cells';
	import { int } from '$lib/format';

	let { label, min, max, log }: { label: string; min: number; max: number; log: boolean } =
		$props();
</script>

<div class="legend">
	<div class="legend-title">{label}{log ? ' (log scale)' : ''}</div>
	<div class="gradient" style:background="linear-gradient(to right, {RAMP.join(', ')})"></div>
	<div class="scale"><span>{int(min)}</span><span>{int(max)}</span></div>
</div>

<style>
	.legend {
		position: absolute;
		bottom: 12px;
		left: 12px;
		z-index: 1;
		background: var(--color-bg-canvas);
		border: 1px solid var(--color-border);
		border-radius: 6px;
		padding: 8px 10px;
		font-size: 11px;
		color: var(--color-text-muted);
	}

	.legend-title {
		font-weight: 500;
		margin-bottom: 4px;
		color: var(--color-text);
	}

	.gradient {
		width: 140px;
		height: 8px;
		border-radius: 3px;
	}

	.scale {
		display: flex;
		justify-content: space-between;
		margin-top: 2px;
	}
</style>
