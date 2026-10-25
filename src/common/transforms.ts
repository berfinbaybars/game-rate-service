import { Transform } from 'class-transformer';

/** Trims and lowercases e-mail input so lookups and uniqueness are case-insensitive. */
export const NormalizeEmail = () =>
	Transform(({ value }) =>
		typeof value === 'string' ? value.trim().toLowerCase() : value,
	);
