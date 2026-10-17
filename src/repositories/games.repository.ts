import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { GameModel } from '../generated/prisma/models/Game';
import { PrismaService } from '../prisma/prisma.service';

const gameListInclude = {
	developer: { select: { id: true, name: true } },
	publisher: { select: { id: true, name: true } },
	genres: { include: { genre: { select: { id: true, name: true } } } },
} satisfies Prisma.GameInclude;

const gameDetailInclude = {
	...gameListInclude,
	platforms: { include: { platform: { select: { id: true, name: true } } } },
} satisfies Prisma.GameInclude;

@Injectable()
export class GamesRepository {
	constructor(private readonly prisma: PrismaService) {}

	count(where: Prisma.GameWhereInput = {}): Promise<number> {
		return this.prisma.game.count({ where });
	}

	async findMany(
		offset: number,
		limit: number,
		where: Prisma.GameWhereInput = {},
	): Promise<GameModel[]> {
		const games = await this.prisma.game.findMany({
			where,
			skip: offset,
			take: limit,
			orderBy: { release_date: 'desc' },
			include: gameListInclude,
		});
		return games;
	}

	async findById(id: number): Promise<GameModel | null> {
		const game = await this.prisma.game.findUnique({
			where: { id },
			include: gameDetailInclude,
		});
		return game ?? null;
	}

	async create(data: Prisma.GameCreateInput): Promise<GameModel> {
		return await this.prisma.game.create({
			data,
			include: gameDetailInclude,
		});
	}

	async update(id: number, data: Prisma.GameUpdateInput): Promise<GameModel> {
		return await this.prisma.game.update({
			where: { id },
			data,
			include: gameDetailInclude,
		});
	}

	async delete(id: number): Promise<GameModel> {
		return await this.prisma.game.delete({
			where: { id },
		});
	}
}
