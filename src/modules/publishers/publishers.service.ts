import {
	ConflictException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { CreatePublisherDto } from '../../dto/publishers/create-publisher.dto';
import { UpdatePublisherDto } from '../../dto/publishers/update-publisher.dto';
import { GameListQueryDto } from '../../dto/games/game-list-query.dto';
import { PaginationQueryDto } from '../../dto/pagination-query.dto';
import { PublishersRepository } from '../../repositories/publishers.repository';
import { CacheService } from '../../cache/cache.service';
import { GamesService } from '../games/games.service';

@Injectable()
export class PublishersService {
	constructor(
		private readonly publishersRepository: PublishersRepository,
		private readonly gamesService: GamesService,
		private readonly cache: CacheService,
	) {}

	list(query: PaginationQueryDto) {
		const key = CacheService.keyFor('publishers', {
			page: query.page,
			limit: query.limit,
		});
		return this.cache.wrap('catalog', key, async () => {
			const [total, publishers] = await Promise.all([
				this.publishersRepository.count(),
				this.publishersRepository.findMany(query.getOffset(), query.limit),
			]);
			return {
				total,
				page: query.page,
				limit: query.limit,
				data: publishers,
			};
		});
	}

	/** Public read, served from cache. */
	async get(id: number) {
		const publisher = await this.cache.wrap('catalog', `publisher:${id}`, () =>
			this.publishersRepository.findById(id),
		);
		if (!publisher) throw new NotFoundException('Publisher not found');
		return publisher;
	}

	/** Uncached existence check used before writes. */
	async findOne(id: number) {
		const publisher = await this.publishersRepository.findById(id);
		if (!publisher) throw new NotFoundException('Publisher not found');
		return publisher;
	}

	async listGames(id: number, query: GameListQueryDto) {
		await this.get(id);
		query.publisher_id = id;
		return this.gamesService.list(query);
	}

	/** Number of games, reviews and the review-weighted average rating. */
	async stats(id: number) {
		await this.get(id);
		return this.gamesService.stats({ publisher_id: id });
	}

	async create(dto: CreatePublisherDto) {
		return this.write(() => this.publishersRepository.create(dto));
	}

	async update(id: number, dto: UpdatePublisherDto) {
		await this.findOne(id);
		return this.write(() => this.publishersRepository.update(id, dto));
	}

	async remove(id: number) {
		await this.findOne(id);
		return this.write(() => this.publishersRepository.delete(id));
	}

	/** Runs a write, maps Prisma errors and invalidates cached catalog and game data. */
	private async write<T>(operation: () => Promise<T>): Promise<T> {
		try {
			const result = await operation();
			// Game responses embed publisher names, so both namespaces go stale.
			await this.cache.invalidate('catalog', 'games');
			return result;
		} catch (error) {
			if (error instanceof Prisma.PrismaClientKnownRequestError) {
				if (error.code === 'P2002') {
					throw new ConflictException('Publisher name already exists');
				}
				if (error.code === 'P2025') {
					throw new NotFoundException('Publisher not found');
				}
			}
			throw error;
		}
	}
}
