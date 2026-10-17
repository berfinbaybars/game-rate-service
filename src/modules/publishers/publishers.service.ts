import {
	ConflictException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { CreatePublisherDto } from '../../dto/publishers/create-publisher.dto';
import { UpdatePublisherDto } from '../../dto/publishers/update-publisher.dto';
import { GamesRepository } from '../../repositories/games.repository';
import { PaginationQueryDto } from '../../dto/pagination-query.dto';
import { PublishersRepository } from '../../repositories/publishers.repository';

@Injectable()
export class PublishersService {
	constructor(
		private readonly publishersRepository: PublishersRepository,
		private readonly gamesRepository: GamesRepository,
	) {}

	async list(query: PaginationQueryDto) {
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
	}

	async findOne(id: number) {
		const publisher = await this.publishersRepository.findById(id);
		if (!publisher) throw new NotFoundException('Publisher not found');
		return publisher;
	}

	async listGames(id: number, query: PaginationQueryDto) {
		await this.findOne(id);
		const where = { publisher_id: id };
		const [total, games] = await Promise.all([
			this.gamesRepository.count(where),
			this.gamesRepository.findMany(query.getOffset(), query.limit, where),
		]);
		return { total, page: query.page, limit: query.limit, data: games };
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

	private async write<T>(operation: () => Promise<T>): Promise<T> {
		try {
			return await operation();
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
