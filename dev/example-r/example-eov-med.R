# Example: essential ocean variables (EOVs) in the French part of the Mediterranean Sea
#
# Three biological groups are explored with the same area, period and grid:
#   - hard and soft corals
#   - seagrass
#   - fishes (bony and cartilaginous)
# Each one is a set of taxa, set with the rank arguments of `set_filters()`
# (`class`, `order`, `family`, `genus`, ...). Names are matched at that rank in the
# parquet, so the rank has to be the one used in the data (e.g. fishes are
# `Teleostei`, not `Actinopterygii`). Different ranks can be mixed: the result is
# the union of the taxa.
#
# Each group is run with `run_analyses()`: the area, period and taxa are applied to
# the OBIS data a single time per group, and all its analyses read the result. This
# is the slow step (it reads all the OBIS data); the analyses themselves are fast.
#
# Run it from the root of the repository (`devtools::load_all("r-package")` loads
# the package from source; with the package installed, use `library(abra)` only).
# Needs a local copy of the OBIS open data (`robisdb::sync_opendata()`) and the
# packages robisdb, sf, dplyr, ggplot2 and mregions2 (for the Mediterranean area).

devtools::load_all("r-package")
library(robisdb)
library(abra)
library(ggplot2)
library(sf)
library(dplyr)
library(obisrecipes)
obis_load_fonts()
sf_use_s2(FALSE)

con <- connect_opendata_local("/Volumes/OBIS2/data/obis_data")

# Area ------------------------------------------------------------------------

target_area <- mregions2::gaz_geometry(25185, multipart = FALSE)
target_area <- st_union(st_buffer(target_area[, 1], 0.01))
plot(target_area)

target_resolution <- 4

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

# Base query shared by all groups
base_query <- con |>
    set_area(target_area) |>
    set_period("2000-01-01", "2025-12-31") |>
    set_grid(grid_type = "h3", resolution = target_resolution)

# One query per group
eov_queries <- lapply(eovs, \(filters) do.call(set_filters, c(list(base_query), filters)))

eov_queries$corals

# Analyses -------------------------------------------------------------------
# The publication dates of the datasets are needed by `publication_information()`
con |> add_dataset_info()

# `run_analyses()` runs a set of analyses with default arguments, and applies the
# selection to the OBIS data only once per group. This is the slow step.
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
