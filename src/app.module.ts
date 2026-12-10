import { ReviewsModule } from './modules/reviews/reviews.module';
import { GenresModule } from './modules/genres/genres.module';
import { PlatformsModule } from './modules/platforms/platforms.module';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { GamesModule } from './modules/games/games.module';
import { AuthModule } from './modules/auth/auth.module';
import { DevelopersModule } from './modules/developers/developers.module';
import { HealthModule } from './modules/health/health.module';
import { PublishersModule } from './modules/publishers/publishers.module';
import { InternalSecretGuard } from './security/internal-secret.guard';
import { RolesGuard } from './security/roles.guard';
import { PrismaModule } from './prisma/prisma.module';
import { CacheModule } from './cache/cache.module';
import { SearchModule } from './modules/search/search.module';
import { UsersModule } from './modules/users/users.module';

@Module({
	imports: [
		ConfigModule.forRoot({
			isGlobal: true,
			envFilePath: ['.env'],
		}),
		PrismaModule,
		CacheModule,
		HealthModule,
		GamesModule,
		ReviewsModule,
		GenresModule,
		PlatformsModule,
		DevelopersModule,
		PublishersModule,
		UsersModule,
		AuthModule,
		SearchModule,
	],
	providers: [
		{
			provide: APP_GUARD,
			useClass: InternalSecretGuard,
		},
		// Runs after the secret check, so forwarded identity headers are trusted here.
		{
			provide: APP_GUARD,
			useClass: RolesGuard,
		},
	],
})
export class AppModule {}
