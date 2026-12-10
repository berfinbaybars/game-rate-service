import {
	ConflictException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { CreateDeveloperDto } from '../../dto/developers/create-developer.dto';
import { UpdateDeveloperDto } from '../../dto/developers/update-developer.dto';
import { GameListQueryDto } from '../../dto/games/game-list-query.dto';
import { PaginationQueryDto } from '../../dto/pagination-query.dto';
import { DevelopersRepository } from '../../repositories/developers.repository';
import { CacheService } from '../../cache/cache.service';
import { GamesService } from '../games/games.service';

@Injectable()
export class DevelopersService {
	constructor(
		private readonly developersRepository: DevelopersRepository,
		private readonly gamesService: GamesService,
		private readonly cache: CacheService,
	) {}

	list(query: PaginationQueryDto) {
		const key = CacheService.keyFor('developers', {
			page: query.page,
			limit: query.limit,
		});
		return this.cache.wrap('catalog', key, async () => {
			const [total, developers] = await Promise.all([
				this.developersRepository.count(),
				this.developersRepository.findMany(query.getOffset(), query.limit),
			]);
			return {
				total,
				page: query.page,
				limit: query.limit,
				data: developers,
			};
		});
	}

	/** Public read, served from cache. */
	async get(id: number) {
		const developer = await this.cache.wrap('catalog', `developer:${id}`, () =>
			this.developersRepository.findById(id),
		);
		if (!developer) throw new NotFoundException('Developer not found');
		return developer;
	}

	/** Uncached existence check used before writes. */
	async findOne(id: number) {
		const developer = await this.developersRepository.findById(id);
		if (!developer) throw new NotFoundException('Developer not found');
		return developer;
	}

	async listGames(id: number, query: GameListQueryDto) {
		await this.get(id);
		query.developer_id = id;
		return this.gamesService.list(query);
	}

	/** Number of games, reviews and the review-weighted average rating. */
	async stats(id: number) {
		await this.get(id);
		return this.gamesService.stats({ developer_id: id });
	}

	async create(dto: CreateDeveloperDto) {
		return this.write(() => this.developersRepository.create(dto));
	}

	async update(id: number, dto: UpdateDeveloperDto) {
		await this.findOne(id);
		return this.write(() => this.developersRepository.update(id, dto));
	}

	async remove(id: number) {
		await this.findOne(id);
		return this.write(() => this.developersRepository.delete(id));
	}

	/** Runs a write, maps Prisma errors and invalidates cached catalog and game data. */
	private async write<T>(operation: () => Promise<T>): Promise<T> {
		try {
			const result = await operation();
			// Game responses embed developer names, so both namespaces go stale.
			await this.cache.invalidate('catalog', 'games');
			return result;
		} catch (error) {
			if (error instanceof Prisma.PrismaClientKnownRequestError) {
				if (error.code === 'P2002') {
					throw new ConflictException('Developer name already exists');
				}
				if (error.code === 'P2025') {
					throw new NotFoundException('Developer not found');
				}
			}
			throw error;
		}
	}
}
