// An R script computing the same metrics on the user's computer, for the areas that are
// too large for the browser. It uses the same SQL as the app.
import { partitionUrl, dataUrl, type Manifest, type Selection } from './data';
import { quote } from './duckdb';
import { serializeConfig } from './config';
import { polygonsOf } from './area';
import { indicatorById } from './indicators';
import {
	cumulativeByPhylumQuery,
	datasetTitlesQuery,
	indicatorQuery,
	RECORD_COLUMNS,
	sourceConditions
} from './queries';
import type { AnalysisConfig, StudyAreaGeometry } from './types';

/** An R raw string, with enough dashes for its content. */
function raw(text: string): string {
	let dashes = '--';
	while (text.includes(`)${dashes}"`)) dashes += '-';
	return `r"${dashes}(${text})${dashes}"`;
}

function toWkt(geometry: StudyAreaGeometry): string {
	const polygons = polygonsOf(geometry).map(
		(rings) => `(${rings.map((ring) => `(${ring.map(([x, y]) => `${x} ${y}`).join(', ')})`).join(', ')})`
	);
	return `MULTIPOLYGON (${polygons.join(', ')})`;
}

const dedent = (sql: string) => sql.replace(/^\n+|\s+$/g, '').replace(/\n\t{3,4}/g, '\n  ').replaceAll('\t', '  ');

export function rScript(
	config: AnalysisConfig,
	manifest: Manifest,
	selection: Selection,
	folder: string
): string {
	const root = dataUrl();
	const paths = selection.ids.map((id) => partitionUrl(manifest, id).slice(root.length));
	const cell = 'h3_string_to_h3(cell)';
	const metrics = config.indicators.map((id) => ({
		name: id as string,
		sql: indicatorQuery(id, config),
		needsDatasets: !!indicatorById.get(id)?.needsDatasets
	}));
	if (config.indicators.includes('cumulative_species')) {
		metrics.push({
			name: 'cumulative_species_by_phylum',
			sql: cumulativeByPhylumQuery(6),
			needsDatasets: false
		});
	}
	metrics.push({ name: 'datasets', sql: datasetTitlesQuery, needsDatasets: false });

	return `# abra metrics of an area, computed on your computer
#
# Created by the OBIS abra app, for data prepared on ${manifest.generated}.
# It downloads ${selection.ids.length} files (up to ${Math.ceil(selection.bytes / 1e6)} MB) into "${folder}/data", computes
# the metrics with DuckDB and writes one CSV file per metric into "${folder}/results".
#
# Needs R 4.0 or later, the packages DBI and duckdb, and internet access.

library(DBI)

data_url <- ${JSON.stringify(root)}
files <- c(
${paths.map((p) => `    ${JSON.stringify(p)}`).join(',\n')}
)
folder <- ${JSON.stringify(folder)}

dir.create(file.path(folder, "results"), recursive = TRUE, showWarnings = FALSE)
writeLines(${raw(serializeConfig(config))}, file.path(folder, "config.json"))

# ---- Download (files already there are kept) --------------------------------

options(timeout = max(3600, getOption("timeout")))
download <- function(path) {
    target <- file.path(folder, "data", path)
    if (!file.exists(target)) {
        message("Downloading ", path)
        dir.create(dirname(target), recursive = TRUE, showWarnings = FALSE)
        partial <- paste0(target, ".part")
        download.file(paste0(data_url, path), partial, mode = "wb", quiet = TRUE)
        file.rename(partial, target)
    }
    target
}
local_files <- vapply(files, download, character(1))
datasets_file <- tryCatch(download("datasets.parquet"), error = function(e) NULL)

# ---- Records of the area ----------------------------------------------------

# a database on disk, so that DuckDB can work with more data than the memory holds
con <- dbConnect(duckdb::duckdb(), dbdir = file.path(folder, "abra.duckdb"))
run <- function(sql) invisible(dbExecute(con, sql))
run("install h3 from community")
run("load h3")
run("install spatial")
run("load spatial")

# the records matching the filters whose cell of resolution ${manifest.resolution} has its centre
# in the area, with their cell at resolution ${config.resolution}
conditions <- ${raw(sourceConditions(config))}
area <- ${raw(quote(toWkt(config.studyArea!)))}
columns <- ${raw(RECORD_COLUMNS.join(', '))}

message("Reading the records of the area")
file_list <- paste(dbQuoteString(con, unname(local_files)), collapse = ", ")
run(paste0(
    "create or replace table records as
    select h3_h3_to_string(h3_cell_to_parent(${cell}, ${config.resolution})) as cell, ", columns, "
    from read_parquet([", file_list, "], hive_partitioning = false)
    where ", conditions, "
      and ST_Intersects(
        ST_Point(h3_cell_to_lng(${cell}), h3_cell_to_lat(${cell})),
        ST_GeomFromText(", area, ")
      )"
))

if (is.null(datasets_file)) {
    warning("datasets.parquet is missing: the publication metrics are skipped")
    run("create or replace table datasets (dataset_id varchar, title varchar, pub_year integer)")
} else {
    run(paste0(
        "create or replace table datasets as select dataset_id, title, pub_year from read_parquet(",
        dbQuoteString(con, datasets_file), ")"
    ))
}

# ---- Metrics ----------------------------------------------------------------

metrics <- list(
${metrics.map((m) => `${m.name} = ${raw('\n' + dedent(m.sql) + '\n')}`).join(',\n\n')}
)
needs_datasets <- c(${metrics.filter((m) => m.needsDatasets).map((m) => JSON.stringify(m.name)).join(', ')})
if (is.null(datasets_file)) metrics <- metrics[setdiff(names(metrics), needs_datasets)]

results <- list()
for (name in names(metrics)) {
    message("Computing ", name)
    results[[name]] <- dbGetQuery(con, metrics[[name]])
    write.csv(results[[name]], file.path(folder, "results", paste0(name, ".csv")), row.names = FALSE, na = "")
}

dbDisconnect(con, shutdown = TRUE)
message("Done. Results in ", normalizePath(file.path(folder, "results")))
`;
}
