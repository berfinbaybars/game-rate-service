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
		GamesRepository,
		UsersRepository,
		DevelopersRepository,
		PublishersRepository,
	],
	exports: [
		AuthsRepository,
		GamesRepository,
		UsersRepository,
		DevelopersRepository,
		PublishersRepository,
	],
})
export class PrismaModule {}
