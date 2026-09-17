import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PublisherModel } from '../generated/prisma/models/Publisher';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PublishersRepository {
	constructor(private readonly prisma: PrismaService) {}

	count(): Promise<number> {
		return this.prisma.publisher.count();
	}

	async findMany(offset: number, limit: number): Promise<PublisherModel[]> {
		const publishers = await this.prisma.publisher.findMany({
			skip: offset,
			take: limit,
			orderBy: { name: 'asc' },
		});
		return publishers;
	}

	async findById(id: number): Promise<PublisherModel | null> {
		const publisher = await this.prisma.publisher.findUnique({
			where: { id },
		});
		return publisher ?? null;
	}

	async create(data: Prisma.PublisherCreateInput): Promise<PublisherModel> {
		return await this.prisma.publisher.create({ data });
	}

	async update(
		id: number,
		data: Prisma.PublisherUpdateInput,
	): Promise<PublisherModel> {
		return await this.prisma.publisher.update({ where: { id }, data });
	}

	async delete(id: number): Promise<PublisherModel> {
		return await this.prisma.publisher.delete({ where: { id } });
	}
}
