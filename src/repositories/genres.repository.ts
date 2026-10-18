import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { GenreModel } from '../generated/prisma/models/Genre';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class GenresRepository {
	constructor(private readonly prisma: PrismaService) {}

	count(): Promise<number> {
		return this.prisma.genre.count();
	}

	async findMany(offset: number, limit: number): Promise<GenreModel[]> {
		const genres = await this.prisma.genre.findMany({
			skip: offset,
			take: limit,
			orderBy: { name: 'asc' },
		});
		return genres;
	}

	async findById(id: number): Promise<GenreModel | null> {
		const genre = await this.prisma.genre.findUnique({
			where: { id },
		});
		return genre ?? null;
	}

	async create(data: Prisma.GenreCreateInput): Promise<GenreModel> {
		return await this.prisma.genre.create({ data });
	}

	async update(id: number, data: Prisma.GenreUpdateInput): Promise<GenreModel> {
		return await this.prisma.genre.update({ where: { id }, data });
	}

	async delete(id: number): Promise<GenreModel> {
		return await this.prisma.genre.delete({ where: { id } });
	}
}
