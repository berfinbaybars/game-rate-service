import { Injectable } from "@nestjs/common";
import { Prisma } from "../generated/prisma/client";
import { GameModel } from "../generated/prisma/models/Game";
import { PrismaService } from "../prisma/prisma.service";
import type {
	GameListQueryDto,
	SortOrder,
} from "../dto/games/game-list-query.dto";

const gameListInclude = {
	developer: { select: { id: true, name: true } },
	publisher: { select: { id: true, name: true } },
	platforms: { include: { platform: { select: { id: true, name: true } } } },
	genres: { include: { genre: { select: { id: true, name: true } } } },
} satisfies Prisma.GameInclude;

const gameDetailInclude = gameListInclude;

/** API shape: rating_sum stays internal and average_rating is null for unrated games. */
export type GameView<T extends GameModel = GameModel> = Omit<
	T,
	"rating_sum" | "average_rating"
> & {
	average_rating: number | null;
};

export interface RatingBucket {
	rating: number;
	count: number;
}

function toView<T extends GameModel>(game: T): GameView<T> {
	const { rating_sum: _ratingSum, average_rating, ...rest } = game;
	return {
		...rest,
		average_rating: game.review_count > 0 ? average_rating : null,
	};
}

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
		orderBy: Prisma.GameOrderByWithRelationInput[] = [
			{ release_date: { sort: "desc", nulls: "last" } },
			{ id: "desc" },
		],
	): Promise<GameView[]> {
		const games = await this.prisma.game.findMany({
			where,
			skip: offset,
			take: limit,
			orderBy,
			include: gameListInclude,
		});
		return games.map(toView);
	}

	/** Filtered, sorted page of games. The query layer OpenSearch can later replace. */
	async search(query: GameListQueryDto) {
		const where = GamesRepository.whereFor(query);
		const [total, data] = await Promise.all([
			this.count(where),
			this.findMany(
				query.getOffset(),
				query.limit,
				where,
				GamesRepository.orderFor(query),
			),
		]);
		return { total, page: query.page, limit: query.limit, data };
	}

	async findById(id: number): Promise<GameView | null> {
		const game = await this.prisma.game.findUnique({
			where: { id },
			include: gameDetailInclude,
		});
		return game ? toView(game) : null;
	}

	/** Review count for each score from 1 to 10 (zeros included). */
	async ratingDistribution(id: number): Promise<RatingBucket[]> {
		const rows = await this.prisma.review.groupBy({
			by: ["rating"],
			where: { game_id: id },
			_count: { _all: true },
		});
		const counts = new Map(rows.map((row) => [row.rating, row._count._all]));
		return Array.from({ length: 10 }, (_, index) => ({
			rating: index + 1,
			count: counts.get(index + 1) ?? 0,
		}));
	}

	async create(data: Prisma.GameCreateInput): Promise<GameView> {
		const game = await this.prisma.game.create({
			data,
			include: gameDetailInclude,
		});
		return toView(game);
	}

	async update(id: number, data: Prisma.GameUpdateInput): Promise<GameView> {
		const update = async (db: Prisma.TransactionClient) => {
			const game = await db.game.update({
				where: { id },
				data,
				include: gameDetailInclude,
			});
			return toView(game);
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

	async delete(id: number): Promise<GameView> {
		return toView(
			await this.prisma.game.delete({
				where: { id },
			}),
		);
	}

	static whereFor(query: GameListQueryDto): Prisma.GameWhereInput {
		const and: Prisma.GameWhereInput[] = [];
		if (query.q) and.push({ title: { contains: query.q, mode: "insensitive" } });
		if (query.genre_id)
			and.push({ genres: { some: { genre_id: query.genre_id } } });
		if (query.platform_id)
			and.push({ platforms: { some: { platform_id: query.platform_id } } });
		if (query.developer_id) and.push({ developer_id: query.developer_id });
		if (query.publisher_id) and.push({ publisher_id: query.publisher_id });
		if (query.released_from || query.released_to)
			and.push({
				release_date: {
					gte: query.released_from ? new Date(query.released_from) : undefined,
					lte: query.released_to ? new Date(query.released_to) : undefined,
				},
			});
		if (query.min_reviews) and.push({ review_count: { gte: query.min_reviews } });
		return and.length ? { AND: and } : {};
	}

	static orderFor(
		query: Pick<GameListQueryDto, "sort" | "order">,
	): Prisma.GameOrderByWithRelationInput[] {
		const sort = query.sort ?? "release_date";
		const order: SortOrder = query.order ?? (sort === "title" ? "asc" : "desc");
		switch (sort) {
			case "title":
				return [{ title: order }, { id: order }];
			case "average_rating":
				// Unrated games store 0, so they sort last when descending.
				return [{ average_rating: order }, { review_count: order }, { id: order }];
			case "review_count":
				return [{ review_count: order }, { id: order }];
			case "created_at":
				return [{ created_at: order }, { id: order }];
			case "release_date":
			default:
				// Unreleased/undated games go last in both directions.
				return [{ release_date: { sort: order, nulls: "last" } }, { id: order }];
		}
	}
}
