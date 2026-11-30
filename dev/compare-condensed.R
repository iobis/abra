# Compares the abra analyses computed from the full OBIS export ("standard") with
# those computed from the condensed data (see `condense-export.R`), for the fishes
# of a small area in the North Atlantic (around Faial and Pico, Azores)
#
# Run it from the root of the repository:
#
#   Rscript compare-condensed.R
#
# Both datasets should come from the same version of the export. Some differences
# are expected: with the condensed data the area is applied to the centre of the
# resolution 9 cells, the resolution 7 cell is the parent of the resolution 9 cell
# and dates only have year and month (see
# `dev/example-r/example-eov-med-condensed.R`).

devtools::load_all("r-package", quiet = TRUE)
library(robisdb)
library(sf)
library(dplyr)

data_path <- Sys.getenv("OBIS_DATA", "/Volumes/OBIS2/data/obis_data")
condensed_path <- Sys.getenv("OBIS_CONDENSED", "/Volumes/OBIS2/data/obis_condensed")

# ---- SETTINGS ----------------------------------------------------------------

bbox <- c(xmin = -29, ymin = 38, xmax = -28, ymax = 39)
period <- c("2000-01-01", "2025-12-31")
resolution <- 7
fishes <- list(
    class = c(
        "Teleostei", "Elasmobranchii", "Holocephali", "Chondrostei",
        "Cladistii", "Myxini", "Petromyzonti"
    )
)
# `publication_information` and `published_by_year` are left out: they need the
# dataset metadata of the OBIS API, and do not depend much on the data used
analyses <- c(
    "basic_stats", "records_by_year", "records_by_month", "cumulative_species",
    "depth_coverage", "depth_bands", "datasets_by_extension", "species_list",
    "records_by_cell", "cell_evenness", "year_information"
)

# ------------------------------------------------------------------------------

area <- st_as_text(st_as_sfc(st_bbox(bbox, crs = 4326)))

limit_resources <- function(con) {
    DBI::dbExecute(con$connection, "set memory_limit = '8GB'")
    DBI::dbExecute(con$connection, "set threads = 4")
    install_h3(con)
    invisible(con)
}

# Applies the filters shared by both approaches and runs the analyses
run <- function(query) {
    query <- query |>
        set_period(period[1], period[2]) |>
        set_grid("h3", resolution) |>
        set_taxonomic_level("family")
    query <- do.call(set_filters, c(list(query), fishes))
    run_analyses(query, analyses)
}

# ---- STANDARD: full export ---------------------------------------------------

message("\n=== Standard (full export)")
time_standard <- system.time({
    con_standard <- connect_opendata_local(data_path)
    limit_resources(con_standard)
    standard <- run(set_area(con_standard, area))
})[["elapsed"]]

# ---- CONDENSED ---------------------------------------------------------------

message("\n=== Condensed")
time_condensed <- system.time({
    partitions <- list.files(condensed_path, pattern = "^cell_res2=")
    stopifnot("No condensed data found" = length(partitions) > 0)
    partition_files <- file.path(condensed_path, partitions, "*.parquet")

    con_condensed <- connect_duckdb(partition_files[1])
    con_condensed$details$type <- "open-data-local"
    limit_resources(con_condensed)
    db <- con_condensed$connection
    quoted <- function(x) as.character(DBI::dbQuoteString(db, x))

    # folders near the area (the margin covers the fine cells going slightly
    # beyond the border of their resolution 2 cell)
    margin <- 2
    DBI::dbWriteTable(
        db, "partitions",
        data.frame(id = sub("^cell_res2=", "", partitions), files = partition_files),
        temporary = TRUE
    )
    near_area <- DBI::dbGetQuery(db, glue::glue(
        "select files from partitions
        where ST_Intersects(
            ST_GeomFromText(h3_cell_to_boundary_wkt(h3_string_to_h3(id))),
            ST_MakeEnvelope(
                {bbox[['xmin']] - margin}, {bbox[['ymin']] - margin},
                {bbox[['xmax']] + margin}, {bbox[['ymax']] + margin}
            )
        )"
    ))$files

    DBI::dbExecute(db, glue::glue(
        "create table condensed_area as
        select
            * exclude (geometry, cell_n_dropped, cell_n_absence),
            h3_cell_to_parent(h3_string_to_h3(cell), {resolution}) as parent
        from read_parquet([{paste(quoted(near_area), collapse = ', ')}], hive_partitioning = false)
        where n_records > 0
            and ST_Intersects(geometry, ST_GeomFromText({quoted(area)}))"
    ))

    # `obis` view with the columns of the full export, one row per record
    DBI::dbExecute(db, 'create or replace view obis as
        select
            dataset_id,
            struct_pack(
                kingdom := kingdom, phylum := phylum, "class" := "class", "order" := "order",
                family := family, genus := genus, species := species,
                scientificName := scientificName, aphiaid := aphiaid,
                redlist_category := redlist_category,
                date_year := date_year,
                date_mid := epoch_ms(make_date(date_year, month, 15)::timestamp),
                decimalLatitude := h3_cell_to_lat(parent),
                decimalLongitude := h3_cell_to_lng(parent),
                minimumDepthInMeters := minimumDepthInMeters,
                maximumDepthInMeters := maximumDepthInMeters
            ) as interpreted,
            struct_pack(
                "http://rs.iobis.org/obis/terms/ExtendedMeasurementOrFact" :=
                    case when has_emof then [true] else [] end,
                "http://rs.gbif.org/terms/1.0/DNADerivedData" :=
                    case when has_dna then [true] else [] end
            ) as extensions,
            false as dropped,
            false as absence
        from condensed_area, range(condensed_area.n_records)')

    # the area was already applied
    condensed <- run(con_condensed)
})[["elapsed"]]

# ---- COMPARISON --------------------------------------------------------------

cat("\n=== Basic statistics\n")
basic <- data.frame(
    metric = names(standard$basic_stats),
    standard = unlist(as.data.frame(standard$basic_stats)),
    condensed = unlist(as.data.frame(condensed$basic_stats)[names(standard$basic_stats)]),
    row.names = NULL
)
basic$difference <- basic$condensed - basic$standard
print(basic, row.names = FALSE)

# For each analysis, the columns identifying a row and the values to compare
specs <- list(
    records_by_year = list(key = "date_year", values = c("n_records", "n_records_species")),
    records_by_month = list(key = "month", values = c("n_records", "n_records_species")),
    cumulative_species = list(key = "first_year", values = c("new_species", "cumulative_species")),
    depth_coverage = list(key = "depth_coverage", values = "total"),
    depth_bands = list(key = "depth_band", values = c("n_species", "n_records")),
    datasets_by_extension = list(key = "type", values = "total"),
    species_list = list(key = "aphiaid", values = c("n_records", "n_datasets", "first_year", "last_year")),
    records_by_cell = list(key = "cell", values = c("n_records", "n_species")),
    year_information = list(key = "year", values = c("i_p", "n_cells"))
)

# Number of rows (years, cells, species...) with a different value, including the
# rows found by only one approach, and the largest difference
compare <- function(analysis) {
    key <- specs[[analysis]]$key
    joined <- full_join(
        as.data.frame(standard[[analysis]]), as.data.frame(condensed[[analysis]]),
        by = key, suffix = c("_s", "_c")
    )
    bind_rows(lapply(specs[[analysis]]$values, function(v) {
        s <- as.numeric(joined[[paste0(v, "_s")]])
        c <- as.numeric(joined[[paste0(v, "_c")]])
        both <- !is.na(s) & !is.na(c)
        data.frame(
            analysis = analysis, value = v, rows = nrow(joined),
            only_standard = sum(!is.na(s) & is.na(c)), only_condensed = sum(is.na(s) & !is.na(c)),
            different = sum(both & s != c),
            max_difference = if (any(both)) max(abs(s[both] - c[both])) else NA
        )
    }))
}

cat("\n=== Differences by analysis (rows: years, cells, species...)\n")
print(bind_rows(lapply(names(specs), compare)), row.names = FALSE)

cat("\n=== Evenness of the records across cells\n")
print(bind_rows(
    standard = as.data.frame(standard$cell_evenness),
    condensed = as.data.frame(condensed$cell_evenness),
    .id = "approach"
), row.names = FALSE)

cat(sprintf("\n=== Time: standard %.0f s, condensed %.0f s\n", time_standard, time_condensed))

disconnect(con_standard)
disconnect(con_condensed)
