import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { PaginationQueryDto } from '../pagination-query.dto';
import { SORT_ORDERS, type SortOrder } from '../games/game-list-query.dto';

const MAX_INT4 = 2_147_483_647;

export const REVIEW_SORT_FIELDS = ['created_at', 'vote_score', 'rating'] as const;
export type ReviewSortField = (typeof REVIEW_SORT_FIELDS)[number];

export class ReviewListQueryDto extends PaginationQueryDto {
	@IsOptional()
	@IsIn(REVIEW_SORT_FIELDS)
	sort: ReviewSortField = 'created_at';

	@IsOptional()
	@IsIn(SORT_ORDERS)
	order: SortOrder = 'desc';
}

/** GET /reviews: the latest-reviews feed, optionally narrowed to one game and/or author. */
export class ReviewFeedQueryDto extends ReviewListQueryDto {
	@IsOptional()
	@Type(() => Number)
	@IsInt()
	@Min(1)
	@Max(MAX_INT4)
	game_id?: number;

	@IsOptional()
	@Type(() => Number)
	@IsInt()
	@Min(1)
	@Max(MAX_INT4)
	user_id?: number;
}
