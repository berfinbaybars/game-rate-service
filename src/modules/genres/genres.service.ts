import {
	ConflictException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { CreateGenreDto } from '../../dto/genres/create-genre.dto';
import { UpdateGenreDto } from '../../dto/genres/update-genre.dto';
import { GameListQueryDto } from '../../dto/games/game-list-query.dto';
import { PaginationQueryDto } from '../../dto/pagination-query.dto';
import { GenresRepository } from '../../repositories/genres.repository';
import { CacheService } from '../../cache/cache.service';
import { GamesService } from '../games/games.service';

@Injectable()
export class GenresService {
	constructor(
		private readonly genresRepository: GenresRepository,
		private readonly gamesService: GamesService,
		private readonly cache: CacheService,
	) {}

	list(query: PaginationQueryDto) {
		const key = CacheService.keyFor('genres', {
			page: query.page,
			limit: query.limit,
		});
		return this.cache.wrap('catalog', key, async () => {
			const [total, genres] = await Promise.all([
				this.genresRepository.count(),
				this.genresRepository.findMany(query.getOffset(), query.limit),
			]);
			return {
				total,
				page: query.page,
				limit: query.limit,
				data: genres,
			};
		});
	}

	/** Public read, served from cache. */
	async get(id: number) {
		const genre = await this.cache.wrap('catalog', `genre:${id}`, () =>
			this.genresRepository.findById(id),
		);
		if (!genre) throw new NotFoundException('Genre not found');
		return genre;
	}

	/** Uncached existence check used before writes. */
	async findOne(id: number) {
		const genre = await this.genresRepository.findById(id);
		if (!genre) throw new NotFoundException('Genre not found');
		return genre;
	}

	async listGames(id: number, query: GameListQueryDto) {
		await this.get(id);
		query.genre_id = id;
		return this.gamesService.list(query);
	}

	/** Number of games, reviews and the review-weighted average rating. */
	async stats(id: number) {
		await this.get(id);
		return this.gamesService.stats({ genre_id: id });
	}

	async create(dto: CreateGenreDto) {
		return this.write(() => this.genresRepository.create(dto));
	}

	async update(id: number, dto: UpdateGenreDto) {
		await this.findOne(id);
		return this.write(() => this.genresRepository.update(id, dto));
	}

	async remove(id: number) {
		await this.findOne(id);
		return this.write(() => this.genresRepository.delete(id));
	}

	/** Runs a write, maps Prisma errors and invalidates cached catalog and game data. */
	private async write<T>(operation: () => Promise<T>): Promise<T> {
		try {
			const result = await operation();
			// Game responses embed genre names, so both namespaces go stale.
			await this.cache.invalidate('catalog', 'games');
			return result;
		} catch (error) {
			if (error instanceof Prisma.PrismaClientKnownRequestError) {
				if (error.code === 'P2002') {
					throw new ConflictException('Genre name already exists');
				}
				if (error.code === 'P2025') {
					throw new NotFoundException('Genre not found');
				}
			}
			throw error;
		}
	}
}
