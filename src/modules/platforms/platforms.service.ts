import {
	ConflictException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { CreatePlatformDto } from '../../dto/platforms/create-platform.dto';
import { UpdatePlatformDto } from '../../dto/platforms/update-platform.dto';
import { GameListQueryDto } from '../../dto/games/game-list-query.dto';
import { PaginationQueryDto } from '../../dto/pagination-query.dto';
import { PlatformsRepository } from '../../repositories/platforms.repository';
import { CacheService } from '../../cache/cache.service';
import { GamesService } from '../games/games.service';

@Injectable()
export class PlatformsService {
	constructor(
		private readonly platformsRepository: PlatformsRepository,
		private readonly gamesService: GamesService,
		private readonly cache: CacheService,
	) {}

	list(query: PaginationQueryDto) {
		const key = CacheService.keyFor('platforms', {
			page: query.page,
			limit: query.limit,
		});
		return this.cache.wrap('catalog', key, async () => {
			const [total, platforms] = await Promise.all([
				this.platformsRepository.count(),
				this.platformsRepository.findMany(query.getOffset(), query.limit),
			]);
			return {
				total,
				page: query.page,
				limit: query.limit,
				data: platforms,
			};
		});
	}

	/** Public read, served from cache. */
	async get(id: number) {
		const platform = await this.cache.wrap('catalog', `platform:${id}`, () =>
			this.platformsRepository.findById(id),
		);
		if (!platform) throw new NotFoundException('Platform not found');
		return platform;
	}

	/** Uncached existence check used before writes. */
	async findOne(id: number) {
		const platform = await this.platformsRepository.findById(id);
		if (!platform) throw new NotFoundException('Platform not found');
		return platform;
	}

	async listGames(id: number, query: GameListQueryDto) {
		await this.get(id);
		query.platform_id = id;
		return this.gamesService.list(query);
	}

	/** Number of games, reviews and the review-weighted average rating. */
	async stats(id: number) {
		await this.get(id);
		return this.gamesService.stats({ platform_id: id });
	}

	async create(dto: CreatePlatformDto) {
		return this.write(() => this.platformsRepository.create(dto));
	}

	async update(id: number, dto: UpdatePlatformDto) {
		await this.findOne(id);
		return this.write(() => this.platformsRepository.update(id, dto));
	}

	async remove(id: number) {
		await this.findOne(id);
		return this.write(() => this.platformsRepository.delete(id));
	}

	/** Runs a write, maps Prisma errors and invalidates cached catalog and game data. */
	private async write<T>(operation: () => Promise<T>): Promise<T> {
		try {
			const result = await operation();
			// Game responses embed platform names, so both namespaces go stale.
			await this.cache.invalidate('catalog', 'games');
			return result;
		} catch (error) {
			if (error instanceof Prisma.PrismaClientKnownRequestError) {
				if (error.code === 'P2002') {
					throw new ConflictException('Platform name already exists');
				}
				if (error.code === 'P2025') {
					throw new NotFoundException('Platform not found');
				}
			}
			throw error;
		}
	}
}
