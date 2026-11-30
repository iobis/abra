import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join, normalize, resolve, sep } from 'node:path';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite';

// Folder the app is served from, e.g. "/abra-app" for a GitHub Pages project site
const base = (process.env.BASE_PATH ?? '') as '' | `/${string}`;

// In `dev` and `preview`, serves the folder DATA_DIR (the output of condense-export.R)
// at <base>/data, with range requests. The data are never copied into the build.
function localData(directory: string | undefined): Plugin {
	const serve = async (req: IncomingMessage, res: ServerResponse) => {
		const root = resolve(directory!);
		const path = decodeURIComponent((req.url ?? '/').split('?')[0]);
		const file = join(root, normalize(path));
		const info = file.startsWith(root + sep) ? await stat(file).catch(() => null) : null;
		if (!info?.isFile()) {
			res.statusCode = 404;
			res.end('Not found');
			return;
		}
		res.setHeader('Accept-Ranges', 'bytes');
		res.setHeader('Cache-Control', 'no-cache');
		if (file.endsWith('.json')) res.setHeader('Content-Type', 'application/json');

		// a single range: "bytes=start-end", "bytes=start-" or "bytes=-length"
		const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
		let start = 0;
		let end = info.size - 1;
		if (range && (range[1] || range[2])) {
			if (range[1]) {
				start = Number(range[1]);
				if (range[2]) end = Math.min(end, Number(range[2]));
			} else {
				start = Math.max(0, info.size - Number(range[2]));
			}
			if (start > end) {
				res.statusCode = 416;
				res.setHeader('Content-Range', `bytes */${info.size}`);
				res.end();
				return;
			}
			res.statusCode = 206;
			res.setHeader('Content-Range', `bytes ${start}-${end}/${info.size}`);
		}
		res.setHeader('Content-Length', end - start + 1);
		if (req.method === 'HEAD' || info.size === 0) res.end();
		else createReadStream(file, { start, end }).pipe(res);
	};
	const mount = (middlewares: Connect.Server) => {
		if (directory) middlewares.use(`${base}/data`, (req, res) => void serve(req, res));
	};
	return {
		name: 'local-data',
		configureServer: (server) => mount(server.middlewares),
		configurePreviewServer: (server) => mount(server.middlewares)
	};
}

export default defineConfig(({ mode }) => {
	const env = loadEnv(mode, process.cwd(), '');
	return {
		plugins: [
			localData(env.DATA_DIR),
			sveltekit({
				compilerOptions: {
					// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
					runes: ({ filename }) =>
						filename.split(/[/\\]/).includes('node_modules') ? undefined : true
				},
				adapter: adapter(),
				paths: { base }
			})
		],
		worker: { format: 'es' as const }
	};
});
