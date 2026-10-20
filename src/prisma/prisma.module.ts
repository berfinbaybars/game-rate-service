import { ReviewsRepository } from '../repositories/reviews.repository';
import { GenresRepository } from '../repositories/genres.repository';
import { PlatformsRepository } from '../repositories/platforms.repository';
import { Global, Module } from '@nestjs/common';
import { DevelopersRepository } from '../repositories/developers.repository';
import { AuthsRepository } from '../repositories/auths.repository';
import { GamesRepository } from '../repositories/games.repository';
import { PublishersRepository } from '../repositories/publishers.repository';
import { UsersRepository } from '../repositories/users.repository';
import { PrismaService } from './prisma.service';

@Global()
@Module({
	providers: [
		PrismaService,
		AuthsRepository,
		ReviewsRepository,
		GamesRepository,
		UsersRepository,
		DevelopersRepository,
		PublishersRepository,
		GenresRepository,
		PlatformsRepository,
	],
	exports: [
		AuthsRepository,
		ReviewsRepository,
		GamesRepository,
		UsersRepository,
		DevelopersRepository,
		PublishersRepository,
		GenresRepository,
		PlatformsRepository,
	],
})
export class PrismaModule {}
