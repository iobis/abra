import type { Row } from './analysis/types';
import { int } from './format';

/** The cards of the basic statistics. */
export function statCards(s: Row) {
	return [
		{ label: 'Records', value: int(s.n_records) },
		{ label: 'Species', value: int(s.n_species) },
		{ label: 'Genera', value: int(s.n_genus) },
		{ label: 'Families', value: int(s.n_family) },
		{ label: 'Orders', value: int(s.n_order) },
		{ label: 'Classes', value: int(s.n_class) },
		{ label: 'Phyla', value: int(s.n_phylum) },
		{ label: 'Datasets', value: int(s.n_datasets) },
		{ label: 'Years', value: s.min_year ? `${s.min_year}–${s.max_year}` : '–' },
		{
			label: 'Threatened species',
			value: int(Number(s.n_species_cr) + Number(s.n_species_en) + Number(s.n_species_vu)),
			note: `CR ${s.n_species_cr} · EN ${s.n_species_en} · VU ${s.n_species_vu}`
		},
		{ label: 'Species with one record', value: int(s.n_species_single_record) },
		{ label: 'Not seen since 1950', value: int(s.n_species_not_seen_since_1950) }
	];
}
