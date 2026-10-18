import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PlatformModel } from '../generated/prisma/models/Platform';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PlatformsRepository {
	constructor(private readonly prisma: PrismaService) {}

	count(): Promise<number> {
		return this.prisma.platform.count();
	}

	async findMany(offset: number, limit: number): Promise<PlatformModel[]> {
		const platforms = await this.prisma.platform.findMany({
			skip: offset,
			take: limit,
			orderBy: { name: 'asc' },
		});
		return platforms;
	}

	async findById(id: number): Promise<PlatformModel | null> {
		const platform = await this.prisma.platform.findUnique({
			where: { id },
		});
		return platform ?? null;
	}

	async create(data: Prisma.PlatformCreateInput): Promise<PlatformModel> {
		return await this.prisma.platform.create({ data });
	}

	async update(
		id: number,
		data: Prisma.PlatformUpdateInput,
	): Promise<PlatformModel> {
		return await this.prisma.platform.update({ where: { id }, data });
	}

	async delete(id: number): Promise<PlatformModel> {
		return await this.prisma.platform.delete({ where: { id } });
	}
}
