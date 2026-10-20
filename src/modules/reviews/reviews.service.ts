import {
	ConflictException,
	ForbiddenException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PaginationQueryDto } from '../../dto/pagination-query.dto';
import { CreateReviewDto } from '../../dto/reviews/create-review.dto';
import { UpdateReviewDto } from '../../dto/reviews/update-review.dto';
import { ReviewsRepository } from '../../repositories/reviews.repository';
import { GamesRepository } from '../../repositories/games.repository';
import { UsersRepository } from '../../repositories/users.repository';

@Injectable()
export class ReviewsService {
	constructor(
		private readonly reviews: ReviewsRepository,
		private readonly games: GamesRepository,
		private readonly users: UsersRepository,
	) {}

	async findOne(id: number) {
		const review = await this.reviews.findById(id);
		if (!review) throw new NotFoundException('Review not found');
		return review;
	}
	async listForGame(id: number, query: PaginationQueryDto) {
		if (!(await this.games.findById(id)))
			throw new NotFoundException('Game not found');
		return this.list({ game_id: id }, query);
	}
	async listForUser(id: number, query: PaginationQueryDto) {
		if (!(await this.users.findById(id)))
			throw new NotFoundException('User not found');
		return this.list({ user_id: id }, query);
	}
	private async list(
		where: Prisma.ReviewWhereInput,
		query: PaginationQueryDto,
	) {
		const [total, data] = await Promise.all([
			this.reviews.count(where),
			this.reviews.findMany(where, query.getOffset(), query.limit),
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
	private async assertOwner(id: number, userId: number) {
		const review = await this.findOne(id);
		if (review.user_id !== userId)
			throw new ForbiddenException(
				'Only the author can change this review',
			);
	}
	private async write<T>(operation: () => Promise<T>): Promise<T> {
		try {
			return await operation();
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
