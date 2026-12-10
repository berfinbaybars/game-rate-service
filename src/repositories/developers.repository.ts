import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { DeveloperModel } from '../generated/prisma/models/Developer';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DevelopersRepository {
	constructor(private readonly prisma: PrismaService) {}

	count(): Promise<number> {
		return this.prisma.developer.count();
	}

	async findMany(offset: number, limit: number): Promise<DeveloperModel[]> {
		const developers = await this.prisma.developer.findMany({
			skip: offset,
			take: limit,
			orderBy: { name: 'asc' },
		});
		return developers;
	}

	/** Case-insensitive name search (trigram-indexed), alphabetical. */
	async search(
		query: string,
		limit: number,
	): Promise<{ total: number; data: DeveloperModel[] }> {
		const where = {
			name: { contains: query, mode: 'insensitive' },
		} satisfies Prisma.DeveloperWhereInput;
		const [total, data] = await Promise.all([
			this.prisma.developer.count({ where }),
			this.prisma.developer.findMany({
				where,
				take: limit,
				orderBy: [{ name: 'asc' }, { id: 'asc' }],
			}),
		]);
		return { total, data };
	}

	async findById(id: number): Promise<DeveloperModel | null> {
		const developer = await this.prisma.developer.findUnique({
			where: { id },
		});
		return developer ?? null;
	}

	async create(data: Prisma.DeveloperCreateInput): Promise<DeveloperModel> {
		return await this.prisma.developer.create({ data });
	}

	async update(
		id: number,
		data: Prisma.DeveloperUpdateInput,
	): Promise<DeveloperModel> {
		return await this.prisma.developer.update({ where: { id }, data });
	}

	async delete(id: number): Promise<DeveloperModel> {
		return await this.prisma.developer.delete({ where: { id } });
	}
}
