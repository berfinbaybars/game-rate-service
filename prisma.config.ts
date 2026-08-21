import { readFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'prisma/config';

function loadEnvFile(filePath: string): void {
	let fileContent: string;

	try {
		fileContent = readFileSync(filePath, 'utf8');
	} catch {
		return;
	}

	for (const line of fileContent.split(/\r?\n/)) {
		const trimmedLine = line.trim();
		if (!trimmedLine || trimmedLine.startsWith('#')) continue;

		const separatorIndex = trimmedLine.indexOf('=');
		if (separatorIndex === -1) continue;

		const key = trimmedLine.slice(0, separatorIndex).trim();
		let value = trimmedLine.slice(separatorIndex + 1).trim();

		if (
			(value.startsWith('"') && value.endsWith('"')) ||
			(value.startsWith("'") && value.endsWith("'"))
		) {
			value = value.slice(1, -1);
		}

		if (key && process.env[key] === undefined) {
			process.env[key] = value;
		}
	}
}

loadEnvFile(path.resolve(__dirname, '.env'));

export default defineConfig({
	schema: 'prisma/schema.prisma',
	migrations: {
		path: 'prisma/migrations',
	},
	datasource: {
		url: process.env.DATABASE_URL ?? '',
	},
});
