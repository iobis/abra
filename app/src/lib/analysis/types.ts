import type { MultiPolygon, Polygon } from 'geojson';

export type StudyAreaGeometry = Polygon | MultiPolygon;

export const RANKS = [
	'kingdom',
	'phylum',
	'class',
	'order',
	'family',
	'genus',
	'species'
] as const;
export type Rank = (typeof RANKS)[number];

/** The settings of an analysis, as saved in the configuration file. */
export interface AnalysisConfig {
	name: string;
	studyArea: StudyAreaGeometry | null;
	/** H3 resolution of the cells of the results. */
	resolution: number;
	/** Months as "YYYY-MM"; empty to leave that end open. */
	period: { start: string; end: string };
	/** Meters; `null` to leave that end open. */
	depth: { min: number | null; max: number | null };
	filters: Record<Rank, string[]> & {
		/** Names matched at any rank. */
		scientificname: string[];
		taxonid: number[];
		datasetid: string[];
		nodeid: string[];
	};
	/** Rank counted by the information metrics. */
	taxonomicLevel: Rank;
	depthBands: number[];
	indicators: IndicatorId[];
}

export const INDICATOR_IDS = [
	'basic_stats',
	'records_by_cell',
	'cell_histogram',
	'cell_evenness',
	'records_by_year',
	'records_by_month',
	'cumulative_species',
	'taxon_level',
	'species_list',
	'depth_coverage',
	'depth_bands',
	'datasets_by_extension',
	'published_by_year',
	'year_information',
	'publication_information'
] as const;
export type IndicatorId = (typeof INDICATOR_IDS)[number];

export type Row = Record<string, string | number | boolean | null>;
