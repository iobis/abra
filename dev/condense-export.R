# Condensed version of the OBIS open data export, organized to be read with HTTP
# range requests (see the web app in `app/`)
#
# Step 1 aggregates the records by H3 cell (resolution 9), dataset, taxon, year, month
# and depth range, into a staging folder partitioned by the resolution 2 cell. It has
# many small files per cell.
#
# Step 2 rewrites each resolution 2 cell as a single file, sorted by taxonomy and with
# small row groups, so that a reader only has to download the columns and the row
# groups it needs. The result is:
#
#   <outdir>/
#     cell_res2=<cell>/data.parquet   one file per resolution 2 cell
#     manifest.json                   the cells, with their number of rows and size
#     datasets.parquet                publication dates and titles of the datasets
#
# Columns: cell, dataset_id, node_ids, the taxon, date_year, month, the depth range,
# n_records, has_emof, has_dna, cell_n_dropped, cell_n_absence and geometry.
#
# Run it with `Rscript condense-export.R`. Environment variables:
#
#   OBIS_DATA        folder with the OBIS open data
#   OBIS_CONDENSED   output folder (step 2)
#   OBIS_STAGING     staging folder (step 1)
#   OBIS_AGGREGATE   "false" to skip step 1 and reuse the staging folder (it can be an
#                    output of the previous version of this script)
#   OBIS_CELLS       comma separated resolution 2 cells, to run step 2 only for them

library(robisdb)
g <- glue::glue

fe <- Sys.getenv("OBIS_DATA", "/Volumes/OBIS2/data/obis_data")
outdir <- Sys.getenv("OBIS_CONDENSED", "/Volumes/OBIS2/data/obis_condensed_web")
staging <- Sys.getenv("OBIS_STAGING", "/Volumes/OBIS2/data/obis_condensed_staging")
aggregate_data <- !identical(tolower(Sys.getenv("OBIS_AGGREGATE", "true")), "false")
only_cells <- Filter(nzchar, strsplit(Sys.getenv("OBIS_CELLS"), ",")[[1]])

# H3 resolutions of the cells, and of the coarser cells used to partition the output
resolution <- 9
partition_resolution <- 2

# Rows per row group, and order of the rows in each file. Sorting by taxonomy lets
# the readers skip the row groups without the taxa they filter
row_group_size <- 20480
sort_by <- 'kingdom, phylum, "class", "order", family, genus, species, cell, dataset_id, date_year, month'

# Number of records to read in step 1, to test it. Use NULL to process everything
sample_rows <- NULL
sample_limit <- if (is.null(sample_rows)) "" else g("limit {format(sample_rows, scientific = FALSE)}")

stopifnot(
    "The output and staging folders should be different" =
        normalizePath(outdir, mustWork = FALSE) != normalizePath(staging, mustWork = FALSE)
)
fs::dir_create(outdir)

if (aggregate_data) sync_opendata_cli(fe)

con <- connect_opendata_local(fe)

run <- function(sql) invisible(DBI::dbExecute(con$connection, sql))
quoted <- function(x) as.character(DBI::dbQuoteString(con$connection, x))

invisible(install_h3(con))
run("install spatial")
run("load spatial")

# Keep DuckDB from taking all the memory; what does not fit goes to temp_directory
run("set memory_limit = '20GB'")
run("set threads = 4")
run(g("set temp_directory = '{outdir}/tmp'"))

# ---- STEP 1: aggregate --------------------------------------------------------

if (aggregate_data) {
    message("Step 1: aggregating the export into ", staging)
    fs::dir_create(staging)

    has_emof <- 'coalesce(len(extensions."http://rs.iobis.org/obis/terms/ExtendedMeasurementOrFact") > 0, false)'
    has_dna <- 'coalesce(len(extensions."http://rs.gbif.org/terms/1.0/DNADerivedData") > 0, false)'

    con |>
        send_query(g(
            'copy (
            -- not materialized: otherwise every column of the records would be kept
            with src as not materialized (
                select
                    *,
                    h3_latlng_to_cell(
                        interpreted.decimalLatitude,
                        interpreted.decimalLongitude,
                        {resolution}
                    ) as cell
                from obis {sample_limit}
            ),

            -- kept records, by cell, dataset, taxon, date and depth
            obis_h as (
                select
                    cell,
                    dataset_id,
                    node_ids,
                    interpreted.aphiaid as aphiaid,
                    interpreted.scientificName as scientificName,
                    interpreted.kingdom as kingdom,
                    interpreted.phylum as phylum,
                    interpreted."class" as "class",
                    interpreted."order" as "order",
                    interpreted.family as family,
                    interpreted.genus as genus,
                    interpreted.species as species,
                    interpreted.redlist_category as redlist_category,
                    interpreted.date_year as date_year,
                    month(epoch_ms(interpreted.date_mid)) as month,
                    interpreted.minimumDepthInMeters as minimumDepthInMeters,
                    interpreted.maximumDepthInMeters as maximumDepthInMeters,
                    count(*) as n_records,
                    bool_or({has_emof}) as has_emof,
                    bool_or({has_dna}) as has_dna
                from src
                where dropped is not true and absence is not true
                group by all
            ),

            -- dropped records and absences, by cell
            obis_c as (
                select
                    cell,
                    count(*) filter (where dropped is true) as n_dropped,
                    count(*) filter (where dropped is not true) as n_absence
                from src
                where dropped is true or absence is true
                group by cell
            )

            -- full join: also keeps the cells with only dropped records or absences
            select
                h3_h3_to_string(cell) as cell,
                h3_h3_to_string(h3_cell_to_parent(cell, {partition_resolution})) as cell_res{partition_resolution},
                * exclude (cell, n_records, has_emof, has_dna, n_dropped, n_absence),
                coalesce(n_records, 0) as n_records,
                coalesce(has_emof, false) as has_emof,
                coalesce(has_dna, false) as has_dna,
                coalesce(n_dropped, 0) as cell_n_dropped,
                coalesce(n_absence, 0) as cell_n_absence,
                -- centroid of the cell
                ST_SetCRS(ST_Point(h3_cell_to_lng(cell), h3_cell_to_lat(cell)), \'OGC:CRS84\') as geometry
            from obis_h
            full join obis_c using (cell)
            -- leaves out the records without coordinates, which have no cell
            where cell is not null
            ) to \'{staging}\' (
                format parquet,
                compression zstd,
                partition_by (cell_res{partition_resolution}),
                overwrite true
            )'
        ))
}

# ---- STEP 2: one sorted file per resolution 2 cell ----------------------------

prefix <- g("cell_res{partition_resolution}=")
folders <- list.files(staging, pattern = paste0("^", prefix, "[0-9a-f]+$"))
stopifnot("No data in the staging folder" = length(folders) > 0)
cells <- sub(prefix, "", folders, fixed = TRUE)
if (length(only_cells) > 0) cells <- intersect(cells, only_cells)
message("Step 2: writing ", length(cells), " files into ", outdir)

# files of a previous run
unlink(
    list.files(outdir, pattern = paste0("^", prefix, "[0-9a-f]+$"), full.names = TRUE),
    recursive = TRUE
)

partitions <- vector("list", length(cells))
for (i in seq_along(cells)) {
    folder <- paste0(prefix, cells[i])
    source_files <- file.path(staging, folder, "*.parquet")
    target <- file.path(outdir, folder, "data.parquet")
    fs::dir_create(dirname(target))

    run(g(
        "copy (
            select * from read_parquet({quoted(source_files)}, hive_partitioning = false)
            order by {sort_by}
        ) to {quoted(target)} (
            format parquet, compression zstd, compression_level 12,
            row_group_size {row_group_size}
        )"
    ))

    stats <- get_query(con, g(
        "select
            count(*)::double as n_rows,
            coalesce(sum(n_records), 0)::double as n_records,
            (select count(*)::double from read_parquet({quoted(source_files)}, hive_partitioning = false)) as n_source
        from read_parquet({quoted(target)}, hive_partitioning = false)"
    ))
    stopifnot("Rows were lost while rewriting a cell" = stats$n_rows == stats$n_source)
    partitions[[i]] <- c(stats$n_rows, stats$n_records, file.size(target))
    if (i %% 500 == 0 || i == length(cells)) message("  ", i, " of ", length(cells))
}
names(partitions) <- cells

# ---- Files used by the readers ------------------------------------------------

jsonlite::write_json(
    list(
        version = 1,
        generated = format(Sys.Date()),
        resolution = resolution,
        partition_resolution = partition_resolution,
        # for each cell: rows, records and size in bytes of its file
        partitions = partitions
    ),
    file.path(outdir, "manifest.json"),
    auto_unbox = TRUE, digits = NA
)

# Publication dates (needed by the publication metrics) and titles of the datasets
datasets_file <- file.path(outdir, "datasets.parquet")
datasets <- try(robis::dataset(), silent = TRUE)
if (inherits(datasets, "try-error")) {
    warning(
        "The OBIS API failed, ", datasets_file, " was not updated. The publication ",
        "metrics need it: run step 2 again later",
        call. = FALSE
    )
} else {
    datasets <- as.data.frame(datasets)[, c("id", "title", "created", "published")]
    DBI::dbWriteTable(con$connection, "datasets", datasets, temporary = TRUE, overwrite = TRUE)
    run(g(
        "copy (
            select
                id as dataset_id,
                title,
                extract(year from coalesce(
                    try_cast(created as timestamp),
                    try_cast(published as timestamp)
                ))::integer as pub_year
            from datasets
            order by id
        ) to {quoted(datasets_file)} (format parquet, compression zstd)"
    ))
}

total <- Reduce(`+`, partitions)
message(
    "Done: ", format(total[1], big.mark = ","), " rows, ",
    format(total[2], big.mark = ","), " records, ",
    round(total[3] / 1e9, 2), " GB in ", outdir
)
disconnect(con)
