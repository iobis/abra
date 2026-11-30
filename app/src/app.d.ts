declare global {
	namespace App {}
	interface ImportMetaEnv {
		readonly VITE_DATA_URL?: string;
		readonly VITE_MAX_ROWS?: string;
		readonly VITE_MAX_FILES?: string;
	}
}

export {};
