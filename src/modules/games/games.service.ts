import { Injectable, NotFoundException } from '@nestjs/common';
import { PaginationQueryDto } from '../../dto/pagination-query.dto';
import { CreateGameDto } from '../../dto/games/create-game.dto';
import { UpdateGameDto } from '../../dto/games/update-game.dto';
import { GamesRepository } from '../../repositories/games.repository';

@Injectable()
export class GamesService {
	constructor(private readonly gamesRepository: GamesRepository) {}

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
		const game = await this.gamesRepository.create({
			title: dto.title,
			release_date: dto.release_date
				? new Date(dto.release_date)
				: undefined,
			description: dto.description,
			developer: dto.developer_id
				? { connect: { id: Number(dto.developer_id) } }
				: undefined,
			publisher: dto.publisher_id
				? { connect: { id: Number(dto.publisher_id) } }
				: undefined,
		});
		return game;
	}

	async update(id: number, dto: UpdateGameDto) {
		await this.findOne(id);
		const game = await this.gamesRepository.update(id, {
			title: dto.title,
			release_date: dto.release_date
				? new Date(dto.release_date)
				: undefined,
			description: dto.description,
			developer: dto.developer_id
				? { connect: { id: Number(dto.developer_id) } }
				: undefined,
			publisher: dto.publisher_id
				? { connect: { id: Number(dto.publisher_id) } }
				: undefined,
		});
		return game;
	}

	async remove(id: number) {
		await this.findOne(id);
		return this.gamesRepository.delete(id);
	}
}
