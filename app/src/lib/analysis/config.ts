// The configuration file: defaults, reading (with validation) and writing
import { z } from 'zod';
import { extractGeometry, geometryProblem } from './area';
import { INDICATOR_IDS, RANKS, type AnalysisConfig, type IndicatorId, type Rank } from './types';

export const MIN_RESOLUTION = 2;
export const MAX_RESOLUTION = 9;

export function defaultConfig(): AnalysisConfig {
	return {
		name: '',
		studyArea: null,
		resolution: 6,
		period: { start: '', end: '' },
		depth: { min: null, max: null },
		filters: {
			kingdom: [],
			phylum: [],
			class: [],
			order: [],
			family: [],
			genus: [],
			species: [],
			scientificname: [],
			taxonid: [],
			datasetid: [],
			nodeid: []
		},
		taxonomicLevel: 'phylum',
		depthBands: [0, 20, 200, 1000],
		indicators: [...INDICATOR_IDS]
	};
}

// "YYYY-MM", also accepting full dates (only their month is used)
const month = z
	.union([z.string(), z.null()])
	.optional()
	.transform((value, ctx) => {
		if (!value) return '';
		const match = /^(\d{4})-(0[1-9]|1[0-2])(-\d{2})?$/.exec(value.trim());
		if (!match) {
			ctx.addIssue({ code: 'custom', message: `"${value}" should be a month, as YYYY-MM` });
			return z.NEVER;
		}
		return `${match[1]}-${match[2]}`;
	});

const names = z
	.union([z.string(), z.array(z.string())])
	.optional()
	.transform((value) =>
		[value ?? []]
			.flat()
			.map((s) => s.trim())
			.filter(Boolean)
	);

const rank = z.enum(RANKS);

const schema = z.object({
	name: z.string().optional(),
	studyArea: z.unknown().optional(),
	// `resolution`, or the `grid` of the OBIS node analysis service
	resolution: z.number().int().optional(),
	grid: z.object({ kind: z.string(), resolution: z.number() }).optional(),
	period: z.object({ start: month, end: month }).optional(),
	depth: z
		.object({ min: z.number().nullable().optional(), max: z.number().nullable().optional() })
		.optional(),
	filters: z
		.object({
			...(Object.fromEntries(RANKS.map((r) => [r, names])) as Record<Rank, typeof names>),
			scientificname: names,
			taxonid: z.array(z.number().int()).optional(),
			datasetid: names,
			nodeid: names
		})
		.optional(),
	taxonomicLevel: rank.optional(),
	depthBands: z
		.array(z.number())
		.min(2)
		.refine((b) => b.every((v, i) => i === 0 || v > b[i - 1]), 'should be increasing')
		.optional(),
	indicators: z.array(z.union([z.string(), z.object({ key: z.string() })])).optional()
});

export function parseConfig(text: string): { config: AnalysisConfig; warnings: string[] } {
	let json: unknown;
	try {
		json = JSON.parse(text);
	} catch {
		throw new Error('The file is not valid JSON.');
	}
	const parsed = schema.safeParse(json);
	if (!parsed.success) {
		const issues = parsed.error.issues
			.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
			.join('; ');
		throw new Error(`Invalid configuration. ${issues}`);
	}
	const data = parsed.data;
	const warnings: string[] = [];
	const config = defaultConfig();

	config.name = data.name ?? '';

	if (data.studyArea) {
		const geometry = extractGeometry(data.studyArea);
		if (!geometry) throw new Error('studyArea should be a GeoJSON Polygon or MultiPolygon.');
		const problem = geometryProblem(geometry);
		if (problem) throw new Error(`studyArea: ${problem}`);
		config.studyArea = geometry;
	}

	if (data.grid && data.grid.kind !== 'h3') {
		warnings.push(`Only H3 grids are supported; the "${data.grid.kind}" grid was ignored.`);
	}
	const resolution = data.resolution ?? (data.grid?.kind === 'h3' ? data.grid.resolution : undefined);
	if (resolution !== undefined) {
		config.resolution = Math.min(MAX_RESOLUTION, Math.max(MIN_RESOLUTION, Math.round(resolution)));
		if (config.resolution !== resolution) {
			warnings.push(
				`Resolution ${resolution} is not available; ${config.resolution} is used (${MIN_RESOLUTION} to ${MAX_RESOLUTION}).`
			);
		}
	}

	if (data.period) config.period = data.period;
	if (data.depth) config.depth = { min: data.depth.min ?? null, max: data.depth.max ?? null };
	if (data.filters) {
		config.filters = { ...data.filters, taxonid: data.filters.taxonid ?? [] };
	}
	if (data.taxonomicLevel) config.taxonomicLevel = data.taxonomicLevel;
	if (data.depthBands) config.depthBands = data.depthBands;

	if (data.indicators) {
		const wanted = data.indicators.map((i) => (typeof i === 'string' ? i : i.key));
		const known = INDICATOR_IDS.filter((id) => wanted.includes(id));
		const unknown = wanted.filter((id) => !INDICATOR_IDS.includes(id as IndicatorId));
		if (unknown.length) warnings.push(`Unknown indicators were ignored: ${unknown.join(', ')}.`);
		if (known.length) config.indicators = known;
		else warnings.push('No known indicator in the file, so all of them are selected.');
	}

	return { config, warnings };
}

export function serializeConfig(config: AnalysisConfig): string {
	const { studyArea, ...rest } = config;
	return JSON.stringify(
		{
			...rest,
			studyArea: studyArea ? { type: 'Feature', properties: {}, geometry: studyArea } : null
		},
		null,
		2
	);
}
