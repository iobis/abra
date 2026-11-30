// DuckDB-WASM, started the first time it is needed. The files are part of the app.
import * as duckdb from '@duckdb/duckdb-wasm';
import ehWorker from '@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url';
import mvpWorker from '@duckdb/duckdb-wasm/dist/duckdb-browser-mvp.worker.js?url';
import ehWasm from '@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url';
import mvpWasm from '@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm?url';
import type { Row } from './types';

let database: Promise<duckdb.AsyncDuckDB> | null = null;

async function start(): Promise<duckdb.AsyncDuckDB> {
	const bundle = await duckdb.selectBundle({
		mvp: { mainModule: mvpWasm, mainWorker: mvpWorker },
		eh: { mainModule: ehWasm, mainWorker: ehWorker }
	});
	const worker = new Worker(bundle.mainWorker!);
	const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), worker);
	await db.instantiate(bundle.mainModule);
	await db.open({
		query: { castBigIntToDouble: true, castDecimalToDouble: true },
		// Find the size of the files with a small range request, which more servers answer
		// correctly than a HEAD request with a range. Files are read in parts; entirely
		// only if the server does not support range requests.
		filesystem: {
			reliableHeadRequests: false,
			allowFullHTTPReads: true,
			forceFullHTTPReads: false
		}
	});
	return db;
}

export function getDatabase(): Promise<duckdb.AsyncDuckDB> {
	database ??= start().catch((error) => {
		database = null;
		throw error;
	});
	return database;
}

/** Stops DuckDB and frees its memory; it is started again when needed. */
export async function resetDatabase(): Promise<void> {
	const current = database;
	database = null;
	await current?.then((db) => db.terminate()).catch(() => {});
}

/** Runs a query and returns its rows as plain objects. */
export async function query(connection: duckdb.AsyncDuckDBConnection, sql: string): Promise<Row[]> {
	const table = await connection.query(sql);
	const columns = table.schema.fields.map((f) => f.name);
	return table.toArray().map((row) => {
		const out: Row = {};
		for (const column of columns) {
			const value = row[column];
			out[column] = typeof value === 'bigint' ? Number(value) : (value ?? null);
		}
		return out;
	});
}

/** A value written as an SQL string. */
export const quote = (value: string) => `'${value.replaceAll("'", "''")}'`;
