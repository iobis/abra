# Example: essential ocean variables (EOVs) in the French part of the Mediterranean Sea,
# using the condensed version of the OBIS open data
#
# Same analyses as `example-eov-med.R`, but reading the Parquet files created by
# `condense-export.R` (records aggregated by H3 cell of resolution 9) and coarsening
# the cells to resolution 7.
#
# The analyses of abra read a table named `obis` with the columns of the full export.
# Instead of changing them, this script:
#   1. loads the part of the condensed data inside the area into a table;
#   2. creates an `obis` view on it with the same columns, in which each row is
#      repeated `n_records` times (abra counts records as rows).
# Everything else is then used as in the other example.
#
# Differences from the full export:
#   - the area is applied to the centre of the resolution 9 cells, in step 1 (do not
#     use `set_area()` on these data);
#   - the resolution 7 cell of a record is the parent of its resolution 9 cell, which
#     can differ from the cell of its coordinates close to the border of a cell;
#   - dates only have year and month, so periods should start on the first day of a
#     month and end on the last one;
#   - quality flags are not available.
#
# Run it from the root of the repository (`devtools::load_all("r-package")` loads
# the package from source; with the package installed, use `library(abra)` only).
# Needs the condensed data and the packages robisdb, sf, dplyr, ggplot2, obisrecipes
# and mregions2 (for the Mediterranean area).

devtools::load_all("r-package")
library(robisdb)
library(abra)
library(ggplot2)
library(sf)
library(dplyr)
library(obisrecipes)
obis_load_fonts()
sf_use_s2(FALSE)

# Folder with the condensed data
condensed_path <- Sys.getenv("OBIS_CONDENSED", "/Volumes/OBIS2/data/obis_condensed")

# Area ------------------------------------------------------------------------

target_area <- mregions2::gaz_geometry(25185, multipart = FALSE)
target_area <- st_union(st_buffer(target_area[, 1], 0.01))
plot(target_area)

target_resolution <- 7

# Condensed data ---------------------------------------------------------------

# The data are partitioned by the resolution 2 cell: one folder per cell
partitions <- list.files(condensed_path, pattern = "^cell_res2=")
stopifnot("No condensed data found" = length(partitions) > 0)
partition_files <- file.path(condensed_path, partitions, "*.parquet")

# A DuckDB connection that abra accepts as a local copy of the OBIS open data
con <- connect_duckdb(partition_files[1])
con$details$type <- "open-data-local"

install_h3(con)
run <- function(sql) invisible(DBI::dbExecute(con$connection, sql))
quoted <- function(x) as.character(DBI::dbQuoteString(con$connection, x))
run("set memory_limit = '8GB'")

# Only the folders near the area are read. The margin (degrees) is needed because
# the fine cells can go slightly beyond the border of their resolution 2 cell
area_bbox <- st_bbox(target_area)
margin <- 2
DBI::dbWriteTable(
    con$connection, "partitions",
    data.frame(id = sub("^cell_res2=", "", partitions), files = partition_files),
    temporary = TRUE
)
near_area <- get_query(con, glue::glue(
    "select files from partitions
    where ST_Intersects(
        ST_GeomFromText(h3_cell_to_boundary_wkt(h3_string_to_h3(id))),
        ST_MakeEnvelope(
            {area_bbox[['xmin']] - margin}, {area_bbox[['ymin']] - margin},
            {area_bbox[['xmax']] + margin}, {area_bbox[['ymax']] + margin}
        )
    )"
))$files

# Records inside the area, with their cell at the target resolution. Rows without
# records (cells with only dropped records or absences) are not needed
run(glue::glue(
    "create table condensed_area as
    select
        * exclude (geometry, cell_n_dropped, cell_n_absence),
        h3_cell_to_parent(h3_string_to_h3(cell), {target_resolution}) as parent
    from read_parquet([{paste(quoted(near_area), collapse = ', ')}], hive_partitioning = false)
    where n_records > 0
        and ST_X(geometry) between {area_bbox[['xmin']]} and {area_bbox[['xmax']]}
        and ST_Y(geometry) between {area_bbox[['ymin']]} and {area_bbox[['ymax']]}
        and ST_Intersects(geometry, ST_GeomFromText({quoted(st_as_text(target_area))}))"
))

# The coordinates are the centre of the target cell, so that the grid of the
# analyses (at the same resolution) gives that cell. The date is the middle of the month
run(
    'create or replace view obis as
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
        node_ids,
        false as dropped,
        false as absence
    from condensed_area, range(condensed_area.n_records)'
)

get_query(con, "select count(*) as n_rows, sum(n_records) as n_records from condensed_area")

# EOV definitions -------------------------------------------------------------

# Arguments of set_filters() for each group
eovs <- list(
    corals = list(
        class = "Octocorallia", # soft corals and sea fans
        order = c("Scleractinia", "Antipatharia") # stony and black corals
    ),
    seagrass = list(
        family = c("Posidoniaceae", "Zosteraceae", "Cymodoceaceae"),
        genus = "Halophila"
    ),
    fishes = list(
        class = c(
            "Teleostei", "Elasmobranchii", "Holocephali", "Chondrostei",
            "Cladistii", "Myxini", "Petromyzonti"
        )
    )
)

# Base query shared by all groups (the area was already applied)
base_query <- con |>
    set_period("2000-01-01", "2025-12-31") |>
    set_grid(grid_type = "h3", resolution = target_resolution)

# One query per group
eov_queries <- lapply(eovs, \(filters) do.call(set_filters, c(list(base_query), filters)))

eov_queries$corals

# Analyses -------------------------------------------------------------------
# The publication dates of the datasets are needed by `publication_information()`
con |> add_dataset_info()

# `run_analyses()` runs a set of analyses with default arguments, and applies the
# selection to the data only once per group.
# A name that matches nothing silently gives zero records: check `n_records`.
analyses <- c(
    "basic_stats", "records_by_year", "cumulative_species", "species_list",
    "records_by_cell", "cell_histogram", "cell_evenness",
    "year_information", "publication_information"
)

results <- lapply(eov_queries, run_analyses, analyses = analyses)

results$corals$basic_stats
results$seagrass$basic_stats
results$fishes$basic_stats

# Combine one analysis across the groups
combine <- function(results, analysis) {
    bind_rows(lapply(names(results), \(eov) {
        mutate(as.data.frame(results[[eov]][[analysis]]), eov = eov)
    }))
}

# Sampling effort over time and species accumulation
records_year <- combine(results, "records_by_year")
cumulative <- combine(results, "cumulative_species")

obis_add_logo(
    ggplot(records_year, aes(date_year, n_records, color = eov)) +
        geom_line() +
        labs(x = NULL, y = "Records", title = "Records by year") +
        theme_obis()
)

obis_add_logo(
    ggplot(cumulative, aes(first_year, cumulative_species, color = eov)) +
        geom_step() +
        labs(x = NULL, y = "Cumulative species", title = "Species accumulation") +
        theme_obis()
)

# Analyses by grid cell -------------------------------------------------------

map_metric <- function(cells, column, title) {
    ggplot(cell_to_polygon(cells, con)) +
        geom_sf(aes(fill = .data[[column]]), color = NA) +
        scale_fill_viridis_c(trans = "log10", name = NULL) +
        labs(title = title) +
        theme_obis()
}

map_metric(results$corals$records_by_cell, "n_species", "Corals: observed number of species")
map_metric(results$seagrass$records_by_cell, "n_species", "Seagrass: observed number of species")
map_metric(results$fishes$records_by_cell, "n_species", "Fishes: observed number of species")

# Observed richness follows sampling effort: read it together with the number of
# records, and with how unevenly the records are spread over the cells
map_metric(results$corals$records_by_cell, "n_records", "Corals: number of records")
map_metric(results$seagrass$records_by_cell, "n_records", "Seagrass: number of records")
map_metric(results$fishes$records_by_cell, "n_records", "Fishes: number of records")

# Number of cells in each class of number of records
cell_hist <- combine(results, "cell_histogram") |>
    mutate(bin = factor(bin, levels = c("1", "100", "1,000", "10,000", ">10,000")))

obis_add_logo(
    ggplot(cell_hist, aes(bin, cells, fill = eov)) +
        geom_col(position = "dodge") +
        labs(
            x = "Records per cell (up to)", y = "Cells",
            title = "Distribution of the records across cells", fill = NULL
        ) +
        theme_obis()
)

# Evenness of the records across cells (0 = concentrated, 1 = evenly spread)
cell_even <- combine(results, "cell_evenness")
cell_even

obis_add_logo(
    ggplot(cell_even, aes(eov, shannon_entropy, fill = eov)) +
        geom_col(show.legend = FALSE) +
        ylim(0, 1) +
        labs(x = NULL, y = "Pielou's evenness", title = "Evenness of records across cells") +
        theme_obis()
)

# Information metrics ---------------------------------------------------------
# Unique combinations of cell and taxon (phylum by default, see
# `set_taxonomic_level()`) instead of records
year_info <- combine(results, "year_information")
pub_info <- combine(results, "publication_information")

# Year information (YI): information by year of observation
ggplot(year_info, aes(year, i_p, color = eov)) +
    geom_line() +
    labs(
        x = NULL, y = "Unique cell-taxon combinations", color = NULL,
        title = "Year information (by observation year)"
    ) +
    theme_obis()

# Publication information (PI): information by year of publication of the datasets
ggplot(pub_info, aes(year, i_p, color = eov)) +
    geom_line() +
    labs(
        x = NULL, y = "Unique cell-year-taxon combinations", color = NULL,
        title = "Publication information (by publication year)"
    ) +
    theme_obis()

# Number of cells covered each year
ggplot(year_info, aes(year, n_cells, color = eov)) +
    geom_line() +
    labs(x = NULL, y = "Cells", color = NULL, title = "Cells with information by year") +
    theme_obis()

# Spatial evenness of the information (coefficient of variation of the combinations
# per cell): higher values mean the information is concentrated in fewer cells
ggplot(year_info, aes(year, cv, color = eov)) +
    geom_line() +
    labs(
        x = NULL, y = "Coefficient of variation", color = NULL,
        title = "Spatial unevenness of the information (YI)"
    ) +
    theme_obis()

# Information over the years, for both metrics
cumulative_info <- bind_rows(
    mutate(year_info, metric = "Year information"),
    mutate(pub_info, metric = "Publication information")
) |>
    arrange(eov, metric, year) |>
    group_by(eov, metric) |>
    ungroup()

ggplot(cumulative_info, aes(year, i_p, color = eov, linetype = metric)) +
    geom_line() +
    scale_y_log10() +
    labs(
        x = NULL, y = "Combinations (log)", color = NULL, linetype = NULL,
        title = "Information"
    ) +
    theme_obis()

disconnect(con)
