import {
	ConflictException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { CreateGenreDto } from '../../dto/genres/create-genre.dto';
import { UpdateGenreDto } from '../../dto/genres/update-genre.dto';
import { GamesRepository } from '../../repositories/games.repository';
import { PaginationQueryDto } from '../../dto/pagination-query.dto';
import { GenresRepository } from '../../repositories/genres.repository';

@Injectable()
export class GenresService {
	constructor(
		private readonly genresRepository: GenresRepository,
		private readonly gamesRepository: GamesRepository,
	) {}

	async list(query: PaginationQueryDto) {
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
	}

	async findOne(id: number) {
		const genre = await this.genresRepository.findById(id);
		if (!genre) throw new NotFoundException('Genre not found');
		return genre;
	}

	async listGames(id: number, query: PaginationQueryDto) {
		await this.findOne(id);
		const where = { genres: { some: { genre_id: id } } };
		const [total, games] = await Promise.all([
			this.gamesRepository.count(where),
			this.gamesRepository.findMany(query.getOffset(), query.limit, where),
		]);
		return { total, page: query.page, limit: query.limit, data: games };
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

	private async write<T>(operation: () => Promise<T>): Promise<T> {
		try {
			return await operation();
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
