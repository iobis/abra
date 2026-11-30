<script lang="ts">
	import { tick } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import informationFigure from '$lib/assets/information-metric.svg';
	import publicationFigure from '$lib/assets/publication-information.svg';
	import { MAX_RESOLUTION, MIN_RESOLUTION } from '$lib/analysis/config';
	import { MAX_FILES, MAX_ROWS } from '$lib/analysis/data';
	import { INDICATORS } from '$lib/analysis/indicators';
	import SidebarNav from '$lib/components/SidebarNav.svelte';
	import WorkspaceLayout from '$lib/components/WorkspaceLayout.svelte';
	import { CELL_SIZE } from '$lib/cell-size';
	import { int } from '$lib/format';
	import { WARNING } from '$lib/prototype';

	const sections = [
		{ id: 'start', label: 'Quick start' },
		{ id: 'study-area', label: 'Study area' },
		{ id: 'settings', label: 'Settings' },
		{ id: 'metrics', label: 'Metrics' },
		{ id: 'run', label: 'Running an analysis' },
		{ id: 'results', label: 'Results and PDF' },
		{ id: 'configuration', label: 'Configuration file' },
		{ id: 'data', label: 'About the data' }
	];

	const resolutions = Array.from(
		{ length: MAX_RESOLUTION - MIN_RESOLUTION + 1 },
		(_, i) => i + MIN_RESOLUTION
	);

	// open the section named in the address, e.g. help#study-area
	afterNavigate(async ({ to }) => {
		const id = to?.url.hash.slice(1);
		if (!id) return;
		await tick();
		document.getElementById(id)?.scrollIntoView();
	});

	const wktExample = 'POLYGON ((2.2 51, 3.4 51, 3.4 51.9, 2.2 51.9, 2.2 51))';
	const geojsonExample = `{
  "type": "Polygon",
  "coordinates": [[[2.2, 51], [3.4, 51], [3.4, 51.9], [2.2, 51.9], [2.2, 51]]]
}`;
	const configExample = `{
  "name": "Azores fishes",
  "studyArea": {
    "type": "Polygon",
    "coordinates": [[[-29, 38], [-28, 38], [-28, 39], [-29, 39], [-29, 38]]]
  },
  "resolution": 7,
  "period": { "start": "2000-01", "end": "2025-12" },
  "depth": { "min": null, "max": null },
  "filters": { "class": ["Teleostei", "Elasmobranchii"] },
  "taxonomicLevel": "family",
  "depthBands": [0, 20, 200, 1000],
  "indicators": ["basic_stats", "records_by_cell", "species_list"]
}`;
</script>

<svelte:head>
	<title>Help · OBIS abra</title>
</svelte:head>

<WorkspaceLayout sidebarTitle="Help">
	{#snippet sidebar()}
		<SidebarNav items={sections} />
	{/snippet}

	<div class="page help">
		<header>
			<h1>Help</h1>
			<p class="muted">
				This app computes the metrics of the abra package (OBIS Area-Based Records Analysis) for
				any area, from the open data of the Ocean Biodiversity Information System. Everything is
				computed in your browser: there is no login, and nothing is stored.
			</p>
			<p class="warning">{WARNING} This is a prototype under development.</p>
		</header>

		<section class="card" id="start">
			<h2>Quick start</h2>
			<ol>
				<li>
					In <a href={resolve('/')}>Study area</a>, draw an area, give one as a file or text, or
					pick an example on the left.
				</li>
				<li>
					In <a href={resolve('/settings')}>Settings</a>, choose the cells, taxa, period, depth and
					metrics. All settings are optional.
				</li>
				<li>Press <strong>Run analysis</strong> in the panel on the right.</li>
				<li>Explore the results, export them as CSV, or create a PDF report.</li>
				<li>
					Download the <a href={resolve('/config')}>configuration file</a> to repeat the analysis
					later: the settings are lost when the page is closed or reloaded.
				</li>
			</ol>
		</section>

		<section class="card" id="study-area">
			<h2>Study area</h2>
			<p>There are three ways to set it. A new area replaces the previous one.</p>
			<h3>Draw it on the map</h3>
			<ul>
				<li><strong>Draw rectangle</strong>: click one corner, then the opposite one.</li>
				<li>
					<strong>Draw polygon</strong>: click to add points; to finish, click the first point,
					double-click, or press <strong>Finish polygon</strong>. Escape cancels.
				</li>
			</ul>
			<h3>Upload a file or paste a text</h3>
			<p>
				Accepted formats are <strong>GeoJSON</strong> (<code>.geojson</code>, <code>.json</code>)
				and <strong>WKT</strong> (<code>.wkt</code>, <code>.txt</code>). Other formats, such as
				shapefiles or GeoPackage, have to be converted first.
			</p>
			<ul>
				<li>
					The geometry has to be a <strong>Polygon</strong> or <strong>MultiPolygon</strong>, with
					longitude then latitude in WGS 84. Holes are allowed.
				</li>
				<li>
					A GeoJSON Feature, FeatureCollection or GeometryCollection can be used: all its polygons
					are combined.
				</li>
				<li>Rings have to be closed (the last position equal to the first).</li>
				<li>
					Areas crossing the antimeridian (180°) have to be split into a MultiPolygon, one part on
					each side.
				</li>
			</ul>
			<p>WKT:</p>
			<pre>{wktExample}</pre>
			<p>GeoJSON:</p>
			<pre>{geojsonExample}</pre>
			<p>In R, an <code>sf</code> object can be converted with:</p>
			<pre>sf::st_as_text(sf::st_union(sf::st_transform(area, 4326)))</pre>
		</section>

		<section class="card" id="settings">
			<h2>Settings</h2>

			<h3>Cells of the results</h3>
			<p>
				Maps and cell metrics use hexagonal <a href="https://h3geo.org" target="_blank" rel="noreferrer">H3</a>
				cells. A higher resolution gives smaller cells. The metrics that count cells (evenness and
				information) depend on it, so compare areas at the same resolution.
			</p>
			<table>
				<thead>
					<tr><th>Resolution</th><th>Average area of a cell</th></tr>
				</thead>
				<tbody>
					{#each resolutions as r (r)}
						<tr><td>{r}</td><td>about {CELL_SIZE[r]}</td></tr>
					{/each}
				</tbody>
			</table>

			<h3>Taxa</h3>
			<ul>
				<li>
					Names are written as in OBIS (accepted names of WoRMS), with capital letters, separated
					by commas.
				</li>
				<li>
					Each field matches its rank only: for example <code>Teleostei</code> in
					<em>Class</em>. <em>Scientific names</em> matches any rank.
				</li>
				<li>
					Records of <strong>any</strong> of the taxa are kept: an order and a family together give
					both groups.
				</li>
				<li>
					<em>AphiaIDs</em> match records identified exactly to that taxon, not to the taxa below
					it.
				</li>
				<li>The examples (fishes, corals, seagrass) fill the fields for you.</li>
				<li>A misspelled name matches nothing: check the number of records.</li>
			</ul>

			<h3>Period and depth</h3>
			<ul>
				<li>
					The period is given in months (<code>2000-01</code>). Either end can be left empty.
				</li>
				<li>
					A depth range keeps the records whose minimum depth is at least the minimum, and whose
					maximum depth is at most the maximum.
				</li>
				<li>
					Records without a date are removed when a period is set, and records without a depth
					when a depth is set.
				</li>
			</ul>

			<h3>Datasets</h3>
			<p>
				OBIS dataset and node identifiers restrict the records to them. They are combined with the
				taxa, period and depth: a record has to satisfy all of them.
			</p>

			<h3>Options of the metrics</h3>
			<ul>
				<li>
					<strong>Rank counted by the information metrics</strong> (default: phylum). When you
					filter a single phylum, choose a lower rank, such as order or family.
				</li>
				<li>
					<strong>Limits of the depth bands</strong>, in meters and increasing. The default,
					<code>0, 20, 200, 1000</code>, gives the bands 0-20, 20-200, 200-1000 and 1000+.
				</li>
			</ul>
		</section>

		<section class="card" id="metrics">
			<h2>Metrics</h2>
			<p>
				Select them in the settings. Their names are those of the functions of the abra package,
				as used in the configuration file.
			</p>
			<dl>
				{#each INDICATORS as indicator (indicator.id)}
					<dt>{indicator.label} <code>{indicator.id}</code></dt>
					<dd>{indicator.description}</dd>
				{/each}
			</dl>

			<h3>Reading the basic statistics</h3>
			<ul>
				<li>Threatened species are those in the Red List categories CR, EN and VU.</li>
				<li>A species with one record has a single record among those of the analysis.</li>
				<li>A species not seen since 1950 has its last record in 1950 or earlier.</li>
			</ul>

			<h3>Information metrics</h3>
			<p>
				They measure how much is known about an area, not how many records were collected, by
				counting the unique combinations of cell and taxon. A place sampled thousands of times for
				the same group counts once. <em>Year information</em> groups them by the year of
				observation.
			</p>
			<img
				src={informationFigure}
				alt="Records are reduced to unique cell and taxon combinations, which are counted per year"
			/>
			<p>
				<em>Publication information</em> groups the datasets by the year they were published, and
				counts the unique combinations of cell, taxon and observation year among them: how much
				new information each year of publishing made available.
			</p>
			<img
				src={publicationFigure}
				alt="Datasets are pooled by publication year, and unique combinations of cell, taxon and observation year are counted"
			/>
			<p>
				The spatial unevenness shown with both is the coefficient of variation of the combinations
				per cell: higher values mean the information is concentrated in fewer cells.
			</p>
		</section>

		<section class="card" id="run">
			<h2>Running an analysis</h2>
			<p>
				The panel on the right shows how much data your area needs. Data are stored in large
				cells, so a small area can still need many rows. Running reads the needed parts of the
				files from the server; it can be cancelled.
			</p>
			<p>
				An analysis does not run in the browser when it needs more than
				<strong>{int(MAX_ROWS)} rows</strong> or <strong>{int(MAX_FILES)} files</strong>. Choose a
				smaller area, or download the <strong>R script</strong> offered instead: it downloads the
				data and computes the same metrics on your computer. It needs R 4.0 or later with the
				packages <code>DBI</code> and <code>duckdb</code>, and is run with
				<code>Rscript name-of-the-script.R</code>. Taxon filters do not reduce the number of rows
				counted for this limit.
			</p>
		</section>

		<section class="card" id="results">
			<h2>Results and PDF</h2>
			<ul>
				<li>Each metric has a chart or map, a table, and a button to export the table as CSV.</li>
				<li>On the map, choose records, species or datasets, and move over a cell for its values.</li>
				<li>
					<strong>Create PDF report</strong>, at the top of the results, shows them as a document.
					When the maps are ready, press <strong>Save as PDF</strong> and choose “Save as PDF” in
					the print dialog of your browser. The report shortens the species and dataset lists: the
					complete ones are in the CSV files.
				</li>
				<li>
					Results are those of the settings used to compute them. Run again after changing the
					settings.
				</li>
			</ul>
		</section>

		<section class="card" id="configuration">
			<h2>Configuration file</h2>
			<p>
				On the <a href={resolve('/config')}>configuration page</a>, download the study area and
				settings as a JSON file, or upload one. Every field is optional.
			</p>
			<pre>{configExample}</pre>
			<p>
				<code>filters</code> accepts <code>kingdom</code>, <code>phylum</code>, <code>class</code>,
				<code>order</code>, <code>family</code>, <code>genus</code>, <code>species</code>,
				<code>scientificname</code>, <code>taxonid</code>, <code>datasetid</code> and
				<code>nodeid</code>. <code>studyArea</code> is GeoJSON.
			</p>
		</section>

		<section class="card" id="data">
			<h2>About the data</h2>
			<p>
				The app reads a condensed version of the OBIS open data, in which records are counted by
				cell, dataset, taxon, month and depth. The date it was prepared is shown with the results.
				Compared with the full data:
			</p>
			<ul>
				<li>dropped records and absences are not counted;</li>
				<li>the study area is applied to the centre of small H3 cells (resolution 9);</li>
				<li>
					the cells of the results are the parents of those cells, which near borders can differ
					from the cells of the coordinates;
				</li>
				<li>dates are precise to the month;</li>
				<li>quality flags are not available.</li>
			</ul>
			<p>
				Numbers of records and species reflect where and when people sampled, not only where
				species live.
			</p>
		</section>
	</div>
</WorkspaceLayout>

<style>
	.card {
		scroll-margin-top: 16px;
		line-height: 1.55;
	}

	h3 {
		font-size: 14px;
		margin: 18px 0 6px;
	}

	ul,
	ol {
		padding-left: 20px;
		margin: 8px 0;
	}

	p {
		margin: 8px 0;
	}

	pre {
		overflow: auto;
		padding: 10px 12px;
		background: var(--color-bg-chrome);
		border-radius: 6px;
		font-size: 12px;
	}

	code {
		font-size: 12px;
		overflow-wrap: anywhere;
	}

	dt {
		font-weight: 600;
		margin-top: 10px;
	}

	dt code {
		font-weight: 400;
		color: var(--color-text-muted);
		margin-left: 4px;
	}

	dd {
		margin: 0;
	}

	table {
		border-collapse: collapse;
		font-size: 13px;
	}

	th,
	td {
		text-align: left;
		padding: 4px 16px 4px 0;
		border-bottom: 1px solid var(--color-border);
	}

	img {
		display: block;
		max-width: 100%;
		height: auto;
		margin: 10px 0;
	}

	.warning {
		font-weight: 600;
		color: var(--color-danger);
	}
</style>
