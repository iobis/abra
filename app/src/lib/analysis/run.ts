// Runs an analysis: reads the records of the area into DuckDB and queries them
import type { AsyncDuckDB, AsyncDuckDBConnection } from '@duckdb/duckdb-wasm';
import { cellToLatLng, cellToParent } from 'h3-js';
import { areaTest } from './area';
import { dataUrl, isTooLarge, partitionUrl, selectPartitions, type Manifest } from './data';
import { getDatabase, query, quote } from './duckdb';
import { indicatorById } from './indicators';
import {
	cumulativeByPhylumQuery,
	datasetTitlesQuery,
	indicatorQuery,
	RECORD_COLUMNS,
	sourceConditions
} from './queries';
import type { AnalysisConfig, IndicatorId, Row } from './types';

export interface Progress {
	message: string;
	/** From 0 to 1. */
	fraction: number;
}

export interface RunResult {
	/** The settings used, to describe the results after they change. */
	config: AnalysisConfig;
	dataDate: string;
	seconds: number;
	files: number;
	nRecords: number;
	tables: Partial<Record<IndicatorId, Row[]>>;
	cumulativeByPhylum: Row[];
	datasets: Row[];
	warnings: string[];
}

// Rows of the files read in each step, to limit the memory used
const BATCH_ROWS = 750_000;

function batches(ids: string[], manifest: Manifest): string[][] {
	const out: string[][] = [];
	let rows = 0;
	for (const id of ids) {
		const n = manifest.partitions[id][0];
		if (!out.length || rows + n > BATCH_ROWS || out[out.length - 1].length >= 25) {
			out.push([]);
			rows = 0;
		}
		out[out.length - 1].push(id);
		rows += n;
	}
	return out;
}

// Reads a batch of files, keeps the cells whose centre is inside the area and adds
// their rows to `records`, with the cell at the resolution of the analysis
async function loadBatch(
	db: AsyncDuckDB,
	connection: AsyncDuckDBConnection,
	urls: string[],
	conditions: string,
	cellInside: (cell: string) => string | null
) {
	await connection.query(`
		create or replace temp table batch as
		select cell, ${RECORD_COLUMNS.join(', ')}
		from read_parquet([${urls.map(quote).join(', ')}], hive_partitioning = false)
		where ${conditions}`);

	const lines = ['cell,parent'];
	for (const row of await query(connection, 'select distinct cell from batch')) {
		const cell = row.cell as string;
		const parent = cellInside(cell);
		if (parent) lines.push(`${cell},${parent}`);
	}
	await db.registerFileText('inside.csv', lines.join('\n') + '\n');
	await connection.query(`
		create or replace temp table inside as
		select * from read_csv('inside.csv', header = true, delim = ',',
			columns = {'cell': 'VARCHAR', 'parent': 'VARCHAR'})`);

	const insert = `select i.parent as cell, b.* exclude (cell) from batch b join inside i using (cell)`;
	await connection.query(`create table if not exists records as ${insert} limit 0`);
	await connection.query(`insert into records ${insert}`);
	await connection.query('drop table batch; drop table inside');
	await db.dropFile('inside.csv');
}

export async function runAnalysis(
	config: AnalysisConfig,
	manifest: Manifest,
	onProgress: (progress: Progress) => void,
	signal: AbortSignal
): Promise<RunResult> {
	if (!config.studyArea) throw new Error('Set a study area first.');
	const started = performance.now();
	const selection = selectPartitions(config.studyArea, manifest);
	if (!selection.ids.length) throw new Error('There are no data in this area.');
	if (isTooLarge(selection)) throw new Error('This area is too large to analyse in the browser.');
	const warnings: string[] = [];

	onProgress({ message: 'Starting DuckDB…', fraction: 0 });
	const db = await getDatabase();
	const connection = await db.connect();
	try {
		await connection.query('drop table if exists records; drop table if exists datasets');

		const inArea = areaTest(config.studyArea);
		const cellInside = (cell: string) => {
			const [lat, lng] = cellToLatLng(cell);
			return inArea(lng, lat) ? cellToParent(cell, config.resolution) : null;
		};
		const conditions = sourceConditions(config);
		const groups = batches(selection.ids, manifest);
		let read = 0;
		for (const group of groups) {
			signal.throwIfAborted();
			onProgress({
				message: `Reading data: ${read} of ${selection.ids.length} files`,
				fraction: (0.8 * read) / selection.ids.length
			});
			await loadBatch(
				db,
				connection,
				group.map((id) => partitionUrl(manifest, id)),
				conditions,
				cellInside
			);
			read += group.length;
		}

		const [{ n }] = await query(
			connection,
			'select coalesce(sum(n_records), 0)::double as n from records'
		);
		const nRecords = n as number;

		// publication dates and titles of the datasets
		let hasDatasets = false;
		try {
			signal.throwIfAborted();
			await connection.query(`
				create table datasets as
				select dataset_id, title, pub_year
				from read_parquet(${quote(dataUrl('datasets.parquet'))})`);
			hasDatasets = true;
		} catch (error) {
			signal.throwIfAborted();
			console.warn(error);
			warnings.push(
				'datasets.parquet could not be read: the publication metrics and dataset titles are missing.'
			);
			await connection.query(
				'create table datasets (dataset_id varchar, title varchar, pub_year integer)'
			);
		}

		const tables: RunResult['tables'] = {};
		const selected = nRecords > 0 ? config.indicators : [];
		for (const [i, id] of selected.entries()) {
			signal.throwIfAborted();
			const indicator = indicatorById.get(id)!;
			if (indicator.needsDatasets && !hasDatasets) continue;
			onProgress({
				message: `Computing: ${indicator.label}`,
				fraction: 0.8 + (0.2 * i) / selected.length
			});
			tables[id] = await query(connection, indicatorQuery(id, config));
		}

		const cumulativeByPhylum =
			nRecords > 0 && config.indicators.includes('cumulative_species')
				? await query(connection, cumulativeByPhylumQuery(6))
				: [];
		const datasets = nRecords > 0 ? await query(connection, datasetTitlesQuery) : [];

		return {
			config,
			dataDate: manifest.generated,
			seconds: (performance.now() - started) / 1000,
			files: selection.ids.length,
			nRecords,
			tables,
			cumulativeByPhylum,
			datasets,
			warnings
		};
	} finally {
		// free the memory used by the records
		await connection
			.query('drop table if exists records; drop table if exists datasets')
			.catch(() => {});
		await connection.close();
	}
}
