import { Injectable } from "@nestjs/common";
import { Prisma } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";

const include = {
  user: { select: { id: true, username: true, avatar_url: true } },
} satisfies Prisma.ReviewInclude;

@Injectable()
export class ReviewsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: number) {
    return this.prisma.review.findUnique({ where: { id }, include });
  }
  count(where: Prisma.ReviewWhereInput) {
    return this.prisma.review.count({ where });
  }
  findMany(where: Prisma.ReviewWhereInput, skip: number, take: number) {
    return this.prisma.review.findMany({
      where,
      skip,
      take,
      include,
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
    });
  }
  create(
    user_id: number,
    game_id: number,
    rating: number,
    content?: string | null,
  ) {
    return this.prisma.review.create({
      data: { user_id, game_id, rating, content },
      include,
    });
  }
  update(
    id: number,
    user_id: number,
    data: { rating?: number; content?: string | null },
  ) {
    return this.prisma.review.update({ where: { id, user_id }, data, include });
  }
  delete(id: number, user_id: number) {
    return this.prisma.review.delete({ where: { id, user_id }, include });
  }
}
