import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

const REQUIRED_ENV = ['DATABASE_URL', 'INTERNAL_API_SECRET'] as const;

async function bootstrap(): Promise<void> {
	const app = await NestFactory.create(AppModule);
	const config = app.get(ConfigService);

	// Fail fast instead of answering every request with 503.
	const missing = REQUIRED_ENV.filter((key) => !config.get<string>(key));
	if (missing.length) {
		throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
	}
	if (config.get<string>('INTERNAL_API_SECRET')!.length < 32) {
		new Logger('Bootstrap').warn(
			'INTERNAL_API_SECRET is shorter than 32 characters; use a long random value outside local dev.',
		);
	}

	app.setGlobalPrefix('api/v1');
	app.useGlobalPipes(
		new ValidationPipe({
			transform: true,
			whitelist: true,
			forbidNonWhitelisted: true,
		}),
	);
	app.enableShutdownHooks();

	const port = Number(config.get<string>('PORT') ?? 3000);
	await app.listen(port);
}

void bootstrap();
