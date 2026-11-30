# abra app

A static web app computing the metrics of the abra package for any area, from the
condensed version of the OBIS open data. Everything runs in the browser with
[DuckDB-WASM](https://duckdb.org/docs/current/clients/wasm/overview): there is no
server code and no login, and nothing is stored.

Built with SvelteKit (Svelte 5).

## Data

The app reads the output of [`condense-export.R`](../dev/condense-export.R):

```sh
# from the root of the repository
Rscript dev/condense-export.R
```

```
<data>/
  cell_res2=<cell>/data.parquet   one file per H3 cell of resolution 2
  manifest.json                   the cells, with their number of rows and size
  datasets.parquet                publication dates and titles of the datasets
```

An output of the aggregation that already exists (many files per cell) can be reused,
running only the step that creates these files:

```sh
OBIS_AGGREGATE=false OBIS_STAGING=/path/to/existing OBIS_CONDENSED=/path/to/data \
  Rscript dev/condense-export.R
```

`datasets.parquet` comes from the OBIS API. Without it, the publication metrics are not
shown.

## Development

```sh
cd app
npm install
DATA_DIR=/path/to/data npm run dev      # or set DATA_DIR in a .env file
```

`DATA_DIR` is served at `/data`, with range requests. Other commands: `npm run check`,
`npm run build`, `npm run preview` (which also serves `DATA_DIR`).

## Deployment

`npm run build` writes a static site to `build/`, to put on any static host. The data
are not part of it. The settings (see `.env.example`) are read at build time:

| Variable         | Meaning                                              | Default                   |
| ---------------- | ---------------------------------------------------- | ------------------------- |
| `VITE_DATA_URL`  | Address of the data folder                           | `data`, next to the app   |
| `BASE_PATH`      | Folder the app is served from, e.g. `/abra-app`      | the root                  |
| `VITE_MAX_ROWS`  | Largest number of rows read in the browser           | 8,000,000                 |
| `VITE_MAX_FILES` | Largest number of files read in the browser          | 100                       |

### GitHub Pages

The workflow [`deploy-app.yml`](../.github/workflows/deploy-app.yml) checks, builds and
publishes the app on every push to `main` that changes it. One-time setup, on GitHub:

1. **Settings → Pages**: set **Source** to **GitHub Actions**.
2. If the data are not at the address written in the workflow, add the repository
   variable `DATA_URL` (**Settings → Secrets and variables → Actions → Variables**).
3. Allow the address of the site (for example `https://<owner>.github.io`, without a
   path) in the CORS policy of the data host.

### Data host

The host of the data should:

- answer **range requests** (`206 Partial Content`). Without them whole files are
  downloaded;
- if it is on another domain, allow **CORS** for `GET` and `HEAD` with the `Range`
  header, and expose `Content-Range` and `Content-Length`
  (`Access-Control-Expose-Headers`).

The browser also downloads the Parquet extension of DuckDB from
`extensions.duckdb.org`, and the basemap from `tiles.obis.org`.

## Use

1. **Study area**: draw a rectangle or a polygon, or give a (Multi)Polygon as GeoJSON
   (`.geojson`, `.json`) or WKT (`.wkt`, `.txt`), in WGS 84.
2. **Settings**: cells of the results, taxa, period, depth, datasets and metrics.
3. **Run analysis**, then explore and export the results (CSV), or create a PDF report
   (saved with the print dialog of the browser).
4. **Configuration file**: download the settings to use them again, or upload them.

The help button explains all of this in the app. Its text is in
`src/routes/help/+page.svelte` and has to follow changes of the settings and metrics.

The app is marked as a **prototype**, with a warning in the footer and in the reports
(`src/lib/prototype.ts`; the footer of the printed pages is in `src/app.css`).

Areas above the limits are not run in the browser. The app offers an R script instead,
which downloads the same files and computes the same metrics (it needs the packages
`DBI` and `duckdb`). It is also available on the configuration page.

### Configuration file

```json
{
  "name": "Azores fishes",
  "studyArea": { "type": "Polygon", "coordinates": [[[-29, 38], [-28, 38], [-28, 39], [-29, 39], [-29, 38]]] },
  "resolution": 7,
  "period": { "start": "2000-01", "end": "2025-12" },
  "depth": { "min": null, "max": null },
  "filters": { "class": ["Teleostei", "Elasmobranchii"] },
  "taxonomicLevel": "family",
  "depthBands": [0, 20, 200, 1000],
  "indicators": ["basic_stats", "records_by_cell", "species_list"]
}
```

Every field is optional. `filters` accepts the ranks (`kingdom` to `species`),
`scientificname` (any rank), `taxonid`, `datasetid` and `nodeid`. The names of the
indicators are those of the functions of the package. `studyArea` can also be a
Feature, and `grid: {"kind": "h3", "resolution": 6}` is read as the resolution.

## Differences from the full export

The metrics are those of the package, computed from aggregated records:

- the area is applied to the centre of H3 cells of resolution 9;
- the cells of the results are the parents of those cells, which near borders can
  differ from the cells of the coordinates;
- dates are precise to the month, and quality flags are not available;
- areas crossing the antimeridian have to be given as a MultiPolygon.

## Code

```
src/lib/analysis/   no interface: configuration, area, queries (SQL), run, R script
src/lib/components/ maps, charts, tables and the workspace layout
src/routes/         study area, settings, results, report, configuration file, help
```

The SQL in `src/lib/analysis/queries.ts` follows the one of the package
(`r-package/R/analysis-*.R`): a change of a metric there has to be repeated here.
