import { Prisma } from '../../generated/prisma/client';
import { GenresRepository } from '../../repositories/genres.repository';
import { PlatformsRepository } from '../../repositories/platforms.repository';
import {
	BadRequestException,
	ConflictException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { PaginationQueryDto } from '../../dto/pagination-query.dto';
import { CreateGameDto } from '../../dto/games/create-game.dto';
import { UpdateGameDto } from '../../dto/games/update-game.dto';
import { DevelopersRepository } from '../../repositories/developers.repository';
import { PublishersRepository } from '../../repositories/publishers.repository';
import { GamesRepository } from '../../repositories/games.repository';

@Injectable()
export class GamesService {
	constructor(
		private readonly gamesRepository: GamesRepository,
		private readonly developersRepository: DevelopersRepository,
		private readonly publishersRepository: PublishersRepository,
		private readonly genresRepository: GenresRepository,
		private readonly platformsRepository: PlatformsRepository,
	) {}

	async list(query: PaginationQueryDto) {
		const offset = query.getOffset();
		const [total, games] = await Promise.all([
			this.gamesRepository.count(),
			this.gamesRepository.findMany(offset, query.limit),
		]);

		return { total, page: query.page, limit: query.limit, data: games };
	}

	async findOne(id: number) {
		const game = await this.gamesRepository.findById(id);
		if (!game) throw new NotFoundException('Game not found');
		return game;
	}

	async create(dto: CreateGameDto) {
		await this.validateCompanies(dto);
		await this.validateAssignments(dto);
		const game = await this.write(() =>
			this.gamesRepository.create({
				...this.assignmentData(dto),
				title: dto.title,
				release_date: dto.release_date ? new Date(dto.release_date) : undefined,
				description: dto.description,
				developer: dto.developer_id
					? { connect: { id: dto.developer_id } }
					: undefined,
				publisher: dto.publisher_id
					? { connect: { id: dto.publisher_id } }
					: undefined,
			}),
		);
		return game;
	}

	async update(id: number, dto: UpdateGameDto) {
		await this.findOne(id);
		await this.validateCompanies(dto);
		await this.validateAssignments(dto);
		const game = await this.write(() =>
			this.gamesRepository.update(id, {
				...this.assignmentData(dto),
				title: dto.title,
				release_date:
					dto.release_date === undefined
						? undefined
						: dto.release_date === null
							? null
							: new Date(dto.release_date),
				description: dto.description,
				developer: this.relationUpdate(dto.developer_id),
				publisher: this.relationUpdate(dto.publisher_id),
			}),
		);
		return game;
	}

	/** undefined leaves the relation alone, null clears it, a number re-points it. */
	private relationUpdate(id: number | null | undefined) {
		if (id === undefined) return undefined;
		if (id === null) return { disconnect: true };
		return { connect: { id } };
	}

	async remove(id: number) {
		await this.findOne(id);
		return this.gamesRepository.delete(id);
	}

	private assignmentData(dto: CreateGameDto | UpdateGameDto) {
		return {
			genres:
				dto.genres === undefined
					? undefined
					: {
							create: dto.genres.map((g) => ({
								genre: { connect: { id: g.genre_id } },
								is_primary: g.is_primary ?? false,
							})),
						},
			platforms:
				dto.platforms === undefined
					? undefined
					: {
							create: dto.platforms.map((p) => ({
								platform: { connect: { id: p.platform_id } },
								release_date: p.release_date ? new Date(p.release_date) : null,
							})),
						},
		};
	}

	private async validateAssignments(dto: CreateGameDto | UpdateGameDto) {
		if ((dto.genres?.filter((g) => g.is_primary).length ?? 0) > 1) {
			throw new BadRequestException(
				'A game can have at most one primary genre',
			);
		}
		await Promise.all([
			...(dto.genres ?? []).map(async (g) => {
				if (!(await this.genresRepository.findById(g.genre_id)))
					throw new NotFoundException('Genre not found');
			}),
			...(dto.platforms ?? []).map(async (p) => {
				if (!(await this.platformsRepository.findById(p.platform_id)))
					throw new NotFoundException('Platform not found');
			}),
		]);
	}

	private async write<T>(operation: () => Promise<T>): Promise<T> {
		try {
			return await operation();
		} catch (error) {
			if (error instanceof Prisma.PrismaClientKnownRequestError) {
				if (error.code === 'P2002')
					throw new ConflictException('Duplicate assignment or primary genre');
				if (error.code === 'P2025' || error.code === 'P2003')
					throw new NotFoundException('Game or related record not found');
			}
			throw error;
		}
	}

	private async validateCompanies(
		dto: CreateGameDto | UpdateGameDto,
	): Promise<void> {
		const [developer, publisher] = await Promise.all([
			dto.developer_id != null
				? this.developersRepository.findById(dto.developer_id)
				: true,
			dto.publisher_id != null
				? this.publishersRepository.findById(dto.publisher_id)
				: true,
		]);
		if (!developer) throw new NotFoundException('Developer not found');
		if (!publisher) throw new NotFoundException('Publisher not found');
	}
}
