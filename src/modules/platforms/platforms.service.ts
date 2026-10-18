import {
	ConflictException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { CreatePlatformDto } from '../../dto/platforms/create-platform.dto';
import { UpdatePlatformDto } from '../../dto/platforms/update-platform.dto';
import { GamesRepository } from '../../repositories/games.repository';
import { PaginationQueryDto } from '../../dto/pagination-query.dto';
import { PlatformsRepository } from '../../repositories/platforms.repository';

@Injectable()
export class PlatformsService {
	constructor(
		private readonly platformsRepository: PlatformsRepository,
		private readonly gamesRepository: GamesRepository,
	) {}

	async list(query: PaginationQueryDto) {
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
	}

	async findOne(id: number) {
		const platform = await this.platformsRepository.findById(id);
		if (!platform) throw new NotFoundException('Platform not found');
		return platform;
	}

	async listGames(id: number, query: PaginationQueryDto) {
		await this.findOne(id);
		const where = { platforms: { some: { platform_id: id } } };
		const [total, games] = await Promise.all([
			this.gamesRepository.count(where),
			this.gamesRepository.findMany(query.getOffset(), query.limit, where),
		]);
		return { total, page: query.page, limit: query.limit, data: games };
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

	private async write<T>(operation: () => Promise<T>): Promise<T> {
		try {
			return await operation();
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
