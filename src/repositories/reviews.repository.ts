import { Injectable } from "@nestjs/common";
import { Prisma } from "../generated/prisma/client";
import { ReviewVoteType } from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";
import type { SortOrder } from "../dto/games/game-list-query.dto";
import type { ReviewSortField } from "../dto/reviews/review-list-query.dto";

const baseInclude = {
  user: { select: { id: true, username: true, avatar_url: true } },
  game: { select: { id: true, title: true, cover_url: true } },
} satisfies Prisma.ReviewInclude;

/** Adds the viewer's own vote (at most one row) when a viewer is known. */
function includeFor(viewerId?: number | null) {
  if (!viewerId) return baseInclude;
  return {
    ...baseInclude,
    votes: {
      where: { user_id: viewerId },
      select: { vote_type: true },
      take: 1,
    },
  } satisfies Prisma.ReviewInclude;
}

type ReviewRow = Prisma.ReviewGetPayload<{ include: typeof baseInclude }> & {
  votes?: { vote_type: ReviewVoteType }[];
};

export type ReviewView = Omit<ReviewRow, "votes"> & {
  viewer_vote: ReviewVoteType | null;
};

function toView(review: ReviewRow): ReviewView {
  const { votes, ...rest } = review;
  return { ...rest, viewer_vote: votes?.[0]?.vote_type ?? null };
}

export interface ReviewSort {
  sort?: ReviewSortField;
  order?: SortOrder;
}

@Injectable()
export class ReviewsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: number, viewerId?: number | null) {
    const review = await this.prisma.review.findUnique({
      where: { id },
      include: includeFor(viewerId),
    });
    return review ? toView(review) : null;
  }
  count(where: Prisma.ReviewWhereInput) {
    return this.prisma.review.count({ where });
  }
  async findMany(
    where: Prisma.ReviewWhereInput,
    skip: number,
    take: number,
    sort: ReviewSort = {},
    viewerId?: number | null,
  ) {
    const reviews = await this.prisma.review.findMany({
      where,
      skip,
      take,
      include: includeFor(viewerId),
      orderBy: ReviewsRepository.orderFor(sort),
    });
    return reviews.map(toView);
  }
  async create(
    user_id: number,
    game_id: number,
    rating: number,
    content?: string | null,
  ) {
    return toView(
      await this.prisma.review.create({
        data: { user_id, game_id, rating, content },
        include: baseInclude,
      }),
    );
  }
  async update(
    id: number,
    user_id: number,
    data: { rating?: number; content?: string | null },
  ) {
    return toView(
      await this.prisma.review.update({
        where: { id, user_id },
        data,
        include: includeFor(user_id),
      }),
    );
  }
  async delete(id: number, user_id: number) {
    return toView(
      await this.prisma.review.delete({
        where: { id, user_id },
        include: baseInclude,
      }),
    );
  }

  /** Review activity of one author. vote_score is the net score their reviews received. */
  async userStats(user_id: number) {
    const result = await this.prisma.review.aggregate({
      where: { user_id },
      _count: { _all: true },
      _avg: { rating: true },
      _sum: { vote_score: true },
    });
    return {
      review_count: result._count._all,
      average_rating: result._avg.rating ?? null,
      vote_score: result._sum.vote_score ?? 0,
    };
  }

  /** Sets the viewer's vote. The vote_score trigger keeps reviews.vote_score in sync. */
  async vote(review_id: number, user_id: number, vote_type: ReviewVoteType) {
    await this.prisma.userReviewPoint.upsert({
      where: { review_id_user_id: { review_id, user_id } },
      create: { review_id, user_id, vote_type },
      update: { vote_type },
    });
  }

  async clearVote(review_id: number, user_id: number) {
    await this.prisma.userReviewPoint.deleteMany({
      where: { review_id, user_id },
    });
  }

  static orderFor({
    sort = "created_at",
    order = "desc",
  }: ReviewSort): Prisma.ReviewOrderByWithRelationInput[] {
    switch (sort) {
      case "vote_score":
        return [{ vote_score: order }, { created_at: "desc" }, { id: "desc" }];
      case "rating":
        return [{ rating: order }, { created_at: "desc" }, { id: "desc" }];
      case "created_at":
      default:
        return [{ created_at: order }, { id: order }];
    }
  }
}
