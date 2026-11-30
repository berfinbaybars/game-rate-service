import { Transform, Type } from 'class-transformer';
import {
	IsDateString,
	IsIn,
	IsInt,
	IsOptional,
	IsString,
	Max,
	MaxLength,
	Min,
} from 'class-validator';
import { PaginationQueryDto } from '../pagination-query.dto';

const MAX_INT4 = 2_147_483_647;

export const GAME_SORT_FIELDS = [
	'release_date',
	'title',
	'average_rating',
	'review_count',
	'created_at',
] as const;
export type GameSortField = (typeof GAME_SORT_FIELDS)[number];
export const SORT_ORDERS = ['asc', 'desc'] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];

const trim = () =>
	Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

/** Filters and sorting shared by /games and the per-genre/platform/company game lists. */
export class GameListQueryDto extends PaginationQueryDto {
	/** Case-insensitive substring match on the title. */
	@IsOptional()
	@trim()
	@IsString()
	@MaxLength(100)
	q?: string;

	@IsOptional()
	@Type(() => Number)
	@IsInt()
	@Min(1)
	@Max(MAX_INT4)
	genre_id?: number;

	@IsOptional()
	@Type(() => Number)
	@IsInt()
	@Min(1)
	@Max(MAX_INT4)
	platform_id?: number;

	@IsOptional()
	@Type(() => Number)
	@IsInt()
	@Min(1)
	@Max(MAX_INT4)
	developer_id?: number;

	@IsOptional()
	@Type(() => Number)
	@IsInt()
	@Min(1)
	@Max(MAX_INT4)
	publisher_id?: number;

	/** Inclusive lower bound on release_date (YYYY-MM-DD). */
	@IsOptional()
	@IsDateString({ strict: true })
	released_from?: string;

	/** Inclusive upper bound on release_date (YYYY-MM-DD). */
	@IsOptional()
	@IsDateString({ strict: true })
	released_to?: string;

	@IsOptional()
	@Type(() => Number)
	@IsInt()
	@Min(0)
	@Max(MAX_INT4)
	min_reviews?: number;

	@IsOptional()
	@IsIn(GAME_SORT_FIELDS)
	sort: GameSortField = 'release_date';

	/** Defaults to asc for title and desc for everything else. */
	@IsOptional()
	@IsIn(SORT_ORDERS)
	order?: SortOrder;
}
