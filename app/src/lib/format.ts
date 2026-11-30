export const int = (value: unknown) =>
	value === null || value === undefined ? '–' : Math.round(Number(value)).toLocaleString('en');

export const compact = (value: number) => value.toLocaleString('en', { notation: 'compact' });

export const megabytes = (bytes: number) =>
	bytes >= 1e9
		? `${(bytes / 1e9).toFixed(1)} GB`
		: `${(bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)} MB`;
