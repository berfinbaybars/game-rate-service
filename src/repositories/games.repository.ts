import { Injectable } from "@nestjs/common";
import { Prisma } from "../generated/prisma/client";
import { GameModel } from "../generated/prisma/models/Game";
import { PrismaService } from "../prisma/prisma.service";

const gameListInclude = {
	developer: { select: { id: true, name: true } },
	publisher: { select: { id: true, name: true } },
	platforms: { include: { platform: { select: { id: true, name: true } } } },
	genres: { include: { genre: { select: { id: true, name: true } } } },
} satisfies Prisma.GameInclude;

const gameDetailInclude = gameListInclude;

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
			orderBy: { release_date: "desc" },
			include: gameListInclude,
		});
		return this.withRatings(games);
	}

	async findById(id: number): Promise<GameModel | null> {
		const game = await this.prisma.game.findUnique({
			where: { id },
			include: gameDetailInclude,
		});
		return game ? (await this.withRatings([game]))[0] : null;
	}

	async create(data: Prisma.GameCreateInput): Promise<GameModel> {
		const game = await this.prisma.game.create({
			data,
			include: gameDetailInclude,
		});
		return (await this.withRatings([game]))[0];
	}

	async update(id: number, data: Prisma.GameUpdateInput): Promise<GameModel> {
		const update = async (db: Prisma.TransactionClient) => {
			const game = await db.game.update({
				where: { id },
				data,
				include: gameDetailInclude,
			});
			return (await this.withRatings([game], db))[0];
		};
		if (data.genres === undefined && data.platforms === undefined)
			return update(this.prisma);
		return this.prisma.$transaction(async (tx) => {
			// Serialize replacements for the same game before clearing its assignments.
			await tx.game.update({ where: { id }, data: { updated_at: new Date() } });
			if (data.genres !== undefined)
				await tx.gameGenre.deleteMany({ where: { game_id: id } });
			if (data.platforms !== undefined)
				await tx.gamePlatform.deleteMany({ where: { game_id: id } });
			return update(tx);
		});
	}

	private async withRatings<T extends { id: number }>(
		games: T[],
		db: Prisma.TransactionClient = this.prisma,
	) {
		if (!games.length) return [];
		const stats = await db.review.groupBy({
			by: ["game_id"],
			where: { game_id: { in: games.map((game) => game.id) } },
			_count: { _all: true },
			_avg: { rating: true },
		});
		const byGame = new Map(stats.map((stat) => [stat.game_id, stat]));
		return games.map((game) => ({
			...game,
			review_count: byGame.get(game.id)?._count._all ?? 0,
			average_rating: byGame.get(game.id)?._avg.rating ?? null,
		}));
	}

	async delete(id: number): Promise<GameModel> {
		return await this.prisma.game.delete({
			where: { id },
		});
	}
}
