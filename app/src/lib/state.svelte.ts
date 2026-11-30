// The state of the app, shared by its pages. The app only runs in the browser
// (no server side rendering), so there is a single user per instance.
import { defaultConfig } from './analysis/config';
import { loadManifest, selectPartitions, type Manifest, type Selection } from './analysis/data';
import { geometryProblem } from './analysis/area';
import { resetDatabase } from './analysis/duckdb';
import { runAnalysis, type Progress, type RunResult } from './analysis/run';
import type { AnalysisConfig, StudyAreaGeometry } from './analysis/types';

class AppState {
	config = $state<AnalysisConfig>(defaultConfig());
	manifest = $state.raw<Manifest | null>(null);
	manifestError = $state('');
	result = $state.raw<RunResult | null>(null);
	progress = $state.raw<Progress | null>(null);
	error = $state('');
	/** Changes when the area is replaced, to move the maps to it. */
	areaVersion = $state(0);

	#controller: AbortController | null = null;

	/** The files needed for the study area. */
	selection = $derived.by<Selection | null>(() => {
		const area = this.config.studyArea;
		if (!area || !this.manifest) return null;
		return selectPartitions($state.snapshot(area) as StudyAreaGeometry, this.manifest);
	});

	get running() {
		return this.progress !== null;
	}

	async loadManifest() {
		this.manifestError = '';
		try {
			this.manifest = await loadManifest();
		} catch (error) {
			this.manifestError = error instanceof Error ? error.message : String(error);
		}
	}

	/** Sets the study area, or returns why it cannot be used. */
	setArea(area: StudyAreaGeometry | null): string | null {
		const problem = area && geometryProblem(area);
		if (problem) return problem;
		this.config.studyArea = area;
		this.areaVersion++;
		return null;
	}

	replaceConfig(config: AnalysisConfig) {
		this.config = config;
		this.areaVersion++;
		this.error = '';
	}

	/** Runs the analysis. Resolves to `true` when there are new results. */
	async run(): Promise<boolean> {
		if (this.running || !this.manifest) return false;
		const controller = new AbortController();
		this.#controller = controller;
		this.error = '';
		this.progress = { message: 'Preparing…', fraction: 0 };
		try {
			const result = await runAnalysis(
				$state.snapshot(this.config) as AnalysisConfig,
				this.manifest,
				(progress) => {
					if (!controller.signal.aborted) this.progress = progress;
				},
				controller.signal
			);
			if (controller.signal.aborted) return false;
			this.result = result;
			return true;
		} catch (error) {
			if (!controller.signal.aborted) {
				console.error(error);
				const message = error instanceof Error ? error.message : String(error);
				this.error = /memory/i.test(message)
					? 'The browser ran out of memory. Choose a smaller area or filter the taxa.'
					: message;
				// a failed query can leave DuckDB unusable
				await resetDatabase();
			}
			return false;
		} finally {
			if (this.#controller === controller) {
				this.#controller = null;
				this.progress = null;
			}
		}
	}

	cancel() {
		this.#controller?.abort();
		this.#controller = null;
		this.progress = null;
		void resetDatabase();
	}
}

export const app = new AppState();
