import {
	ConflictException,
	ForbiddenException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { ReviewVoteType } from '../../generated/prisma/enums';
import { CreateReviewDto } from '../../dto/reviews/create-review.dto';
import { UpdateReviewDto } from '../../dto/reviews/update-review.dto';
import {
	ReviewFeedQueryDto,
	ReviewListQueryDto,
} from '../../dto/reviews/review-list-query.dto';
import { ReviewsRepository } from '../../repositories/reviews.repository';
import { GamesRepository } from '../../repositories/games.repository';
import { UsersRepository } from '../../repositories/users.repository';
import { CacheService } from '../../cache/cache.service';

@Injectable()
export class ReviewsService {
	constructor(
		private readonly reviews: ReviewsRepository,
		private readonly games: GamesRepository,
		private readonly users: UsersRepository,
		private readonly cache: CacheService,
	) {}

	async findOne(id: number, viewerId?: number | null) {
		const review = await this.reviews.findById(id, viewerId);
		if (!review) throw new NotFoundException('Review not found');
		return review;
	}
	/** Latest-reviews feed, optionally narrowed to a game and/or an author. */
	feed(query: ReviewFeedQueryDto, viewerId?: number | null) {
		const where: Prisma.ReviewWhereInput = {};
		if (query.game_id) where.game_id = query.game_id;
		if (query.user_id) where.user_id = query.user_id;
		return this.list(where, query, viewerId);
	}
	async listForGame(
		id: number,
		query: ReviewListQueryDto,
		viewerId?: number | null,
	) {
		if (!(await this.games.findById(id)))
			throw new NotFoundException('Game not found');
		return this.list({ game_id: id }, query, viewerId);
	}
	async listForUser(
		id: number,
		query: ReviewListQueryDto,
		viewerId?: number | null,
	) {
		if (!(await this.users.findById(id)))
			throw new NotFoundException('User not found');
		return this.list({ user_id: id }, query, viewerId);
	}
	async userStats(id: number) {
		if (!(await this.users.findById(id)))
			throw new NotFoundException('User not found');
		return this.reviews.userStats(id);
	}
	private async list(
		where: Prisma.ReviewWhereInput,
		query: ReviewListQueryDto,
		viewerId?: number | null,
	) {
		const [total, data] = await Promise.all([
			this.reviews.count(where),
			this.reviews.findMany(
				where,
				query.getOffset(),
				query.limit,
				{ sort: query.sort, order: query.order },
				viewerId,
			),
		]);
		return { total, page: query.page, limit: query.limit, data };
	}
	async create(userId: number, dto: CreateReviewDto) {
		if (!(await this.users.findById(userId)))
			throw new NotFoundException('User not found');
		if (!(await this.games.findById(dto.game_id)))
			throw new NotFoundException('Game not found');
		return this.write(() =>
			this.reviews.create(userId, dto.game_id, dto.rating, dto.content),
		);
	}
	async update(id: number, userId: number, dto: UpdateReviewDto) {
		await this.assertOwner(id, userId);
		return this.write(() => this.reviews.update(id, userId, dto));
	}
	async remove(id: number, userId: number) {
		await this.assertOwner(id, userId);
		return this.write(() => this.reviews.delete(id, userId));
	}
	async vote(id: number, userId: number, voteType: ReviewVoteType) {
		const review = await this.findOne(id);
		if (review.user_id === userId)
			throw new ForbiddenException('You cannot vote on your own review');
		try {
			await this.reviews.vote(id, userId, voteType);
		} catch (error) {
			if (
				error instanceof Prisma.PrismaClientKnownRequestError &&
				(error.code === 'P2003' || error.code === 'P2025')
			)
				throw new NotFoundException('Review or user not found');
			throw error;
		}
		return this.findOne(id, userId);
	}
	async clearVote(id: number, userId: number) {
		await this.findOne(id);
		await this.reviews.clearVote(id, userId);
		return this.findOne(id, userId);
	}
	private async assertOwner(id: number, userId: number) {
		const review = await this.findOne(id);
		if (review.user_id !== userId)
			throw new ForbiddenException(
				'Only the author can change this review',
			);
	}
	/** Runs a review write; game ratings change with it, so cached game data is dropped. */
	private async write<T>(operation: () => Promise<T>): Promise<T> {
		try {
			const result = await operation();
			await this.cache.invalidate('games');
			return result;
		} catch (error) {
			if (error instanceof Prisma.PrismaClientKnownRequestError) {
				if (error.code === 'P2002')
					throw new ConflictException(
						'You already reviewed this game',
					);
				if (error.code === 'P2025')
					throw new NotFoundException('Review not found');
				if (error.code === 'P2003')
					throw new NotFoundException('Game or user not found');
			}
			throw error;
		}
	}
}
