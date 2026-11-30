// The SQL of the metrics of the abra package, adapted to the condensed data: each row
// of the table `records` stands for `n_records` records, and `cell` is already at the
// resolution of the analysis.
import { quote } from './duckdb';
import { RANKS, type AnalysisConfig, type IndicatorId, type Rank } from './types';

const column = (name: string) => `"${name}"`;
const list = (values: string[]) => values.map(quote).join(', ');
const total = (condition?: string) =>
	`coalesce(sum(n_records)${condition ? ` filter (where ${condition})` : ''}, 0)::double`;

// Months counted from year 0
const monthNumber = (month: string) => {
	const [year, m] = month.split('-').map(Number);
	return year * 12 + m - 1;
};

/** Conditions on the condensed files, from the filters of the analysis. */
export function sourceConditions(config: AnalysisConfig): string {
	const { filters, period, depth } = config;
	const where = ['n_records > 0'];

	// taxa given at any rank are combined (their union)
	const taxa: string[] = [];
	for (const rank of RANKS) {
		if (filters[rank].length) taxa.push(`${column(rank)} in (${list(filters[rank])})`);
	}
	if (filters.scientificname.length) {
		const names = list(filters.scientificname);
		for (const name of ['scientificName', ...RANKS]) taxa.push(`${column(name)} in (${names})`);
	}
	if (filters.taxonid.length) {
		taxa.push(`aphiaid in (${filters.taxonid.map((id) => Math.trunc(id)).join(', ')})`);
	}
	if (taxa.length) where.push(`(${taxa.join(' or ')})`);

	if (filters.datasetid.length) where.push(`dataset_id in (${list(filters.datasetid)})`);
	if (filters.nodeid.length) where.push(`list_has_any(node_ids, [${list(filters.nodeid)}])`);

	// records without a date or a depth do not satisfy a period or depth range
	if (period.start) where.push(`date_year * 12 + month - 1 >= ${monthNumber(period.start)}`);
	if (period.end) where.push(`date_year * 12 + month - 1 <= ${monthNumber(period.end)}`);
	if (depth.min !== null) where.push(`minimumDepthInMeters >= ${Number(depth.min)}`);
	if (depth.max !== null) where.push(`maximumDepthInMeters <= ${Number(depth.max)}`);

	return where.join('\n  and ');
}

/** Columns read from the files, besides `cell`. */
export const RECORD_COLUMNS = [
	'dataset_id',
	'aphiaid',
	...RANKS.map(column),
	'redlist_category',
	'date_year',
	'month',
	'minimumDepthInMeters as depth_min',
	'maximumDepthInMeters as depth_max',
	'n_records',
	'has_emof',
	'has_dna'
];

function depthBandCase(breaks: number[]): string {
	const whens = [
		`when depth_m is null then 'Unknown'`,
		`when depth_m < ${breaks[0]} then '<${breaks[0]}'`
	];
	for (let i = 0; i < breaks.length - 1; i++) {
		whens.push(
			`when depth_m >= ${breaks[i]} and depth_m < ${breaks[i + 1]} then '${breaks[i]}-${breaks[i + 1]}'`
		);
	}
	return `case ${whens.join(' ')} else '${breaks[breaks.length - 1]}+' end`;
}

const speciesFirstSeen = (rank?: Rank) => `
	select ${rank ? `${column(rank)} as taxon,` : ''} species, min(date_year) as first_year
	from records
	where species is not null and date_year is not null ${rank ? `and ${column(rank)} is not null` : ''}
	group by all`;

const informationSummary = `
	per_cell as (select year, cell, count(*) as n from combos group by year, cell)
	select year, sum(n)::double as i_p, count(*) as n_cells, stddev_samp(n) / avg(n) as cv
	from per_cell
	group by year
	order by year`;

export function indicatorQuery(id: IndicatorId, config: AnalysisConfig): string {
	const rank = column(config.taxonomicLevel);
	switch (id) {
		case 'basic_stats':
			return `
				with species_stats as (
					select species, max(redlist_category) as redlist, sum(n_records) as n, max(date_year) as last_year
					from records where species is not null group by species
				),
				redlist_stats as (
					select
						count(*) filter (where redlist = 'CR') as n_species_cr,
						count(*) filter (where redlist = 'EN') as n_species_en,
						count(*) filter (where redlist = 'VU') as n_species_vu,
						count(*) filter (where redlist = 'NT') as n_species_nt,
						count(*) filter (where redlist = 'EX') as n_species_ex,
						count(*) filter (where n = 1) as n_species_single_record,
						count(*) filter (where last_year <= 1950) as n_species_not_seen_since_1950
					from species_stats
				),
				basic as (
					select
						${total()} as n_records,
						count(distinct species) as n_species,
						count(distinct genus) as n_genus,
						count(distinct family) as n_family,
						count(distinct "order") as n_order,
						count(distinct "class") as n_class,
						count(distinct phylum) as n_phylum,
						count(distinct dataset_id) as n_datasets,
						min(date_year) as min_year,
						max(date_year) as max_year
					from records
				)
				select * from basic cross join redlist_stats`;

		case 'records_by_cell':
			return `
				select cell, ${total()} as n_records, count(distinct species) as n_species,
					count(distinct dataset_id) as n_datasets
				from records group by cell order by cell`;

		case 'cell_histogram':
			return `
				with cells as (select cell, sum(n_records) as total from records group by cell)
				select
					case
						when total <= 1 then '1'
						when total <= 100 then '100'
						when total <= 1000 then '1,000'
						when total <= 10000 then '10,000'
						else '>10,000'
					end as bin,
					count(*) as cells
				from cells group by bin order by min(total)`;

		case 'cell_evenness':
			return `
				with cells as (select cell, sum(n_records)::double as total from records group by cell),
				with_p as (select total / sum(total) over () as p from cells)
				select
					count(*) as n_cells,
					round(-sum(p * ln(p)) / nullif(ln(greatest(count(*), 1)), 0), 3) as shannon_entropy
				from with_p`;

		case 'records_by_year':
			return `
				select date_year, ${total()} as n_records,
					${total('species is not null')} as n_records_species
				from records where date_year is not null
				group by date_year order by date_year`;

		case 'records_by_month':
			return `
				select month, (month - 1) // 3 + 1 as quarter, ${total()} as n_records,
					${total('species is not null')} as n_records_species
				from records where month is not null
				group by month order by month`;

		case 'cumulative_species':
			return `
				with first_seen as (${speciesFirstSeen()})
				select first_year, count(*) as new_species,
					sum(count(*)) over (order by first_year)::double as cumulative_species
				from first_seen group by first_year order by first_year`;

		case 'taxon_level':
			return `
				with taxa as (
					select distinct species, genus, family, "order", "class", phylum, kingdom from records
				),
				ranked as (
					select case
						when species is not null then 'Species'
						when genus is not null then 'Genus'
						when family is not null then 'Family'
						when "order" is not null then 'Order'
						when "class" is not null then 'Class'
						when phylum is not null then 'Phylum'
						when kingdom is not null then 'Kingdom'
						else 'Other'
					end as higher_level
					from taxa
				)
				select higher_level, count(*) as total,
					count(*) * 100.0 / sum(count(*)) over () as total_perc
				from ranked group by higher_level
				order by case higher_level
					when 'Species' then 1 when 'Genus' then 2 when 'Family' then 3
					when 'Order' then 4 when 'Class' then 5 when 'Phylum' then 6
					when 'Kingdom' then 7 else 8 end`;

		case 'species_list':
			return `
				select aphiaid, max(species) as species, max(genus) as genus, max(family) as family,
					max("order") as "order", max("class") as "class", max(phylum) as phylum,
					max(kingdom) as kingdom, max(redlist_category) as redlist_category,
					${total()} as n_records, count(distinct dataset_id) as n_datasets,
					min(date_year) as first_year, max(date_year) as last_year
				from records where aphiaid is not null
				group by aphiaid order by n_records desc, aphiaid`;

		case 'depth_coverage':
			return `
				with coverage as (
					select case
							when depth_min is not null and depth_max is not null then 'Both'
							when depth_min is not null then 'Minimum depth only'
							when depth_max is not null then 'Maximum depth only'
							else 'None'
						end as depth_coverage,
						${total()} as total
					from records group by depth_coverage
				)
				select depth_coverage, total, round(total * 100.0 / sum(total) over (), 2) as total_perc
				from coverage order by depth_coverage`;

		case 'depth_bands':
			return `
				with depths as (
					select species, n_records, coalesce(depth_min, depth_max) as depth_m from records
				),
				banded as (select *, ${depthBandCase(config.depthBands)} as depth_band from depths)
				select depth_band, count(distinct species) as n_species, ${total()} as n_records
				from banded group by depth_band order by min(depth_m) nulls last`;

		case 'datasets_by_extension':
			return `
				with datasets_found as (
					select dataset_id, bool_or(has_emof) as emof, bool_or(has_dna) as dna
					from records group by dataset_id
				),
				typed as (
					select case
						when emof and dna then 'DNA and eMoF'
						when emof then 'eMoF'
						when dna then 'DNA'
						else 'None'
					end as type
					from datasets_found
				)
				select type, count(*) as total, count(*) * 100.0 / sum(count(*)) over () as total_perc
				from typed group by type order by type`;

		case 'published_by_year':
			return `
				with found as (select dataset_id, sum(n_records) as n from records group by dataset_id)
				select pub_year as year, count(*) as n_datasets, sum(n)::double as n_records,
					sum(count(*)) over (order by pub_year)::double as cumulative_datasets,
					sum(sum(n)) over (order by pub_year)::double as cumulative_records
				from found join datasets using (dataset_id)
				where pub_year is not null
				group by pub_year order by pub_year`;

		case 'year_information':
			return `
				with combos as (
					select distinct date_year as year, cell, ${rank} as taxon from records
					where date_year is not null and ${rank} is not null
				),
				${informationSummary}`;

		case 'publication_information':
			return `
				with combos as (
					select distinct pub_year as year, cell, date_year, ${rank} as taxon
					from records join datasets using (dataset_id)
					where pub_year is not null and date_year is not null and ${rank} is not null
				),
				${informationSummary}`;
	}
}

/** Species accumulation inside each of the phyla with most species. */
export const cumulativeByPhylumQuery = (limit: number) => `
	with first_seen as (${speciesFirstSeen('phylum')}),
	top as (select taxon from first_seen group by taxon order by count(*) desc, taxon limit ${limit})
	select taxon as phylum, first_year, count(*) as new_species,
		sum(count(*)) over (partition by taxon order by first_year)::double as cumulative_species
	from first_seen where taxon in (select taxon from top)
	group by taxon, first_year order by taxon, first_year`;

/** Titles of the datasets with records in the analysis. */
export const datasetTitlesQuery = `
	select dataset_id, any_value(title) as title, any_value(pub_year) as pub_year,
		sum(n_records)::double as n_records, count(distinct species) as n_species
	from records left join datasets using (dataset_id)
	group by dataset_id order by n_records desc, dataset_id`;
