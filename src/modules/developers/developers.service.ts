import { Injectable, NotFoundException } from '@nestjs/common';
import { PaginationQueryDto } from '../../dto/pagination-query.dto';
import { CreateDeveloperDto } from '../../dto/developers/create-developer.dto';
import { UpdateDeveloperDto } from '../../dto/developers/update-developer.dto';
import { DevelopersRepository } from '../../repositories/developers.repository';

@Injectable()
export class DevelopersService {
	constructor(private readonly developersRepository: DevelopersRepository) {}

	async list(query: PaginationQueryDto) {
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
	}

	async findOne(id: number) {
		const developer = await this.developersRepository.findById(id);
		if (!developer) throw new NotFoundException('Developer not found');
		return developer;
	}

	async create(dto: CreateDeveloperDto) {
		return this.developersRepository.create(dto);
	}

	async update(id: number, dto: UpdateDeveloperDto) {
		await this.findOne(id);
		return this.developersRepository.update(id, dto);
	}

	async remove(id: number) {
		await this.findOne(id);
		return this.developersRepository.delete(id);
	}
}
