import { Injectable } from '@nestjs/common';
import { CacheService } from '../../cache/cache.service';
import { SearchQueryDto } from '../../dto/search-query.dto';
import { DevelopersRepository } from '../../repositories/developers.repository';
import { GamesRepository } from '../../repositories/games.repository';
import { PublishersRepository } from '../../repositories/publishers.repository';

/**
 * Header quick-search across games, developers and publishers, backed by PostgreSQL
 * trigram indexes. The response shape is meant to survive a move to OpenSearch.
 */
@Injectable()
export class SearchService {
	constructor(
		private readonly games: GamesRepository,
		private readonly developers: DevelopersRepository,
		private readonly publishers: PublishersRepository,
		private readonly cache: CacheService,
	) {}

	search({ q, limit }: SearchQueryDto) {
		const key = CacheService.keyFor('search', { q: q.toLowerCase(), limit });
		// Catalog writes bump the games namespace too, so company renames show up here.
		return this.cache.wrap('games', key, async () => {
			const gameWhere = { title: { contains: q, mode: 'insensitive' as const } };
			const [gameTotal, games, developers, publishers] = await Promise.all([
				this.games.count(gameWhere),
				// Popular matches first: what people most likely mean.
				this.games.findMany(
					0,
					limit,
					gameWhere,
					GamesRepository.orderFor({ sort: 'review_count', order: 'desc' }),
				),
				this.developers.search(q, limit),
				this.publishers.search(q, limit),
			]);
			return {
				query: q,
				games: { total: gameTotal, data: games },
				developers,
				publishers,
			};
		});
	}
}
