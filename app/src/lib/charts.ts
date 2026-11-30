// Observable Plot options of the charts of the results
import * as Plot from '@observablehq/plot';
import type { Row } from './analysis/types';
import { compact } from './format';

export const ACCENT = '#0076cc';
// Categorical colours, in this order (validated for colour vision deficiencies)
export const CATEGORICAL = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17'];

type Options = (width: number) => Plot.PlotOptions;

const yearAxis = { label: null, tickFormat: 'd' } as const;
const countAxis = (label: string) => ({ label, tickFormat: compact, grid: true });

/** A bar for each year. */
export const yearBars =
	(rows: Row[], x: string, y: string, label: string): Options =>
	(width) => ({
		width,
		height: 240,
		marginLeft: 52,
		x: yearAxis,
		y: countAxis(label),
		marks: [
			Plot.rectY(rows, {
				x1: (d: Row) => Number(d[x]) - 0.4,
				x2: (d: Row) => Number(d[x]) + 0.4,
				y,
				fill: ACCENT,
				tip: true,
				title: (d: Row) => `${d[x]}\n${label}: ${Number(d[y]).toLocaleString('en')}`
			}),
			Plot.ruleY([0])
		]
	});

/** A line over the years. */
export const yearLine =
	(rows: Row[], x: string, y: string, label: string): Options =>
	(width) => ({
		width,
		height: 220,
		marginLeft: 52,
		x: yearAxis,
		y: countAxis(label),
		marks: [
			Plot.line(rows, { x, y, stroke: ACCENT, strokeWidth: 2 }),
			Plot.dot(rows, { x, y, fill: ACCENT, r: 2 }),
			Plot.tip(
				rows,
				Plot.pointerX({
					x,
					y,
					title: (d: Row) => `${d[x]}\n${label}: ${Number(d[y]).toLocaleString('en', { maximumFractionDigits: 3 })}`
				})
			),
			Plot.ruleY([0])
		]
	});

/** A vertical bar for each category, in the order of the rows. */
export const categoryBars =
	(rows: Row[], x: string, y: string, label: string, name = (v: unknown) => String(v)): Options =>
	(width) => ({
		width,
		height: 220,
		marginLeft: 52,
		x: { label: null, domain: rows.map((d) => name(d[x])) },
		y: countAxis(label),
		marks: [
			Plot.barY(rows, {
				x: (d: Row) => name(d[x]),
				y,
				fill: ACCENT,
				rx: 3,
				tip: true,
				title: (d: Row) => `${name(d[x])}\n${label}: ${Number(d[y]).toLocaleString('en')}`
			}),
			Plot.ruleY([0])
		]
	});

/** A horizontal bar for each category, with its value written next to it. */
export const horizontalBars =
	(rows: Row[], category: string, value: string, label: string): Options =>
	(width) => ({
		width,
		height: rows.length * 30 + 40,
		marginLeft: 140,
		marginRight: 60,
		x: countAxis(label),
		y: { label: null, domain: rows.map((d) => String(d[category])) },
		marks: [
			Plot.barX(rows, {
				y: (d: Row) => String(d[category]),
				x: value,
				fill: ACCENT,
				rx: 3,
				tip: true,
				title: (d: Row) => `${d[category]}\n${label}: ${Number(d[value]).toLocaleString('en')}`
			}),
			Plot.text(rows, {
				y: (d: Row) => String(d[category]),
				x: value,
				text: (d: Row) => Number(d[value]).toLocaleString('en'),
				dx: 4,
				textAnchor: 'start',
				fill: 'currentColor'
			}),
			Plot.ruleX([0])
		]
	});

/** Cumulative number of species of each phylum. */
export const phylumLines = (rows: Row[]): Options => {
	const phyla = [...new Set(rows.map((d) => String(d.phylum)))];
	return (width) => ({
		width,
		height: 260,
		marginLeft: 52,
		x: yearAxis,
		y: countAxis('Species'),
		color: { domain: phyla, range: CATEGORICAL, legend: true },
		marks: [
			Plot.line(rows, {
				x: 'first_year',
				y: 'cumulative_species',
				stroke: 'phylum',
				strokeWidth: 2,
				curve: 'step-after'
			}),
			Plot.tip(
				rows,
				Plot.pointer({
					x: 'first_year',
					y: 'cumulative_species',
					title: (d: Row) => `${d.phylum}, ${d.first_year}\nSpecies: ${d.cumulative_species}`
				})
			),
			Plot.ruleY([0])
		]
	});
};
