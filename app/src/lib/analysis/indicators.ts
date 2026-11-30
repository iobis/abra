import type { IndicatorId } from './types';

export interface Indicator {
	id: IndicatorId;
	group: string;
	label: string;
	description: string;
	/** Needs `datasets.parquet` (publication dates). */
	needsDatasets?: boolean;
}

/** The metrics of the abra package, with the same names as its functions. */
export const INDICATORS: Indicator[] = [
	{
		id: 'basic_stats',
		group: 'Overview',
		label: 'Basic statistics',
		description:
			'Records, species and higher taxa, years covered, datasets, and Red List and rarity counts.'
	},
	{
		id: 'records_by_cell',
		group: 'Map',
		label: 'Records and species by cell',
		description: 'Records, species and datasets in each H3 cell.'
	},
	{
		id: 'cell_histogram',
		group: 'Map',
		label: 'Records per cell',
		description: 'Number of cells in each class of number of records.'
	},
	{
		id: 'cell_evenness',
		group: 'Map',
		label: 'Evenness across cells',
		description:
			"Pielou's evenness of the records across cells: 0 when concentrated in few cells, 1 when evenly spread."
	},
	{
		id: 'records_by_year',
		group: 'Time',
		label: 'Records by year',
		description: 'Records per observation year.'
	},
	{
		id: 'records_by_month',
		group: 'Time',
		label: 'Records by month',
		description: 'Records per month of the year, all years together, to show seasonality.'
	},
	{
		id: 'cumulative_species',
		group: 'Time',
		label: 'Species accumulation',
		description: 'Cumulative number of species by the year they were first recorded.'
	},
	{
		id: 'taxon_level',
		group: 'Taxonomy',
		label: 'Taxonomic resolution',
		description: 'Level to which each distinct taxon in the records is identified.'
	},
	{
		id: 'species_list',
		group: 'Taxonomy',
		label: 'Species list',
		description: 'One row per taxon, with its records, datasets and first and last year.'
	},
	{
		id: 'depth_coverage',
		group: 'Depth',
		label: 'Depth information',
		description: 'Records with minimum and maximum depth, only one of them, or none.'
	},
	{
		id: 'depth_bands',
		group: 'Depth',
		label: 'Depth bands',
		description:
			'Species and records in each depth band (the minimum depth of a record, or its maximum when missing).'
	},
	{
		id: 'datasets_by_extension',
		group: 'Datasets',
		label: 'Datasets by extension',
		description:
			'Datasets with measurements (eMoF), DNA derived data, both or none among their records.'
	},
	{
		id: 'published_by_year',
		group: 'Datasets',
		label: 'Datasets by publication year',
		description: 'Datasets and their records (inside the area) by the year they were published.',
		needsDatasets: true
	},
	{
		id: 'year_information',
		group: 'Information',
		label: 'Year information',
		description:
			'Unique combinations of cell and taxon recorded in each observation year, regardless of when they were published.'
	},
	{
		id: 'publication_information',
		group: 'Information',
		label: 'Publication information',
		description:
			'Unique combinations of cell, observation year and taxon among the records published in each year.',
		needsDatasets: true
	}
];

export const indicatorById = new Map(INDICATORS.map((i) => [i.id, i]));
