import { INestApplication, ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
import { Prisma } from "../src/generated/prisma/client";
import { PrismaService } from "../src/prisma/prisma.service";

describe("Reviews", () => {
  let app: INestApplication;
  let baseUrl: string;
  const user = { id: 2, username: "reviewer", avatar_url: null };
  const review = {
    id: 3,
    game_id: 1,
    user_id: 2,
    rating: 10,
    content: "Great",
    vote_score: 0,
    user,
  };
  const game = { id: 1, title: "Game" };
  const prisma = {
    review: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      groupBy: jest.fn(),
    },
    game: { findUnique: jest.fn(), findMany: jest.fn(), count: jest.fn() },
    user: { findUnique: jest.fn() },
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(ConfigService)
      .useValue({ get: () => "test-secret" })
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.listen(0, "127.0.0.1");
    baseUrl = `${await app.getUrl()}/api/v1`;
  });
  afterAll(async () => {
    await app?.close();
  });
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.review.findUnique.mockResolvedValue(review);
    prisma.review.findMany.mockResolvedValue([review]);
    prisma.review.count.mockResolvedValue(1);
    prisma.review.create.mockResolvedValue(review);
    prisma.review.update.mockResolvedValue(review);
    prisma.review.delete.mockResolvedValue(review);
    prisma.review.groupBy.mockResolvedValue([]);
    prisma.game.findUnique.mockResolvedValue(game);
    prisma.game.findMany.mockResolvedValue([game]);
    prisma.game.count.mockResolvedValue(1);
    prisma.user.findUnique.mockResolvedValue(user);
  });
  const request = (
    path: string,
    method = "GET",
    body?: unknown,
    identity: string | null = "2",
  ) =>
    fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        "content-type": "application/json",
        "x-secret-gr8": "test-secret",
        ...(identity === null ? {} : { "user-id": identity }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  it("creates a rating of 10 for the authenticated author and selects only public author fields", async () => {
    const response = await request("/reviews", "POST", {
      game_id: 1,
      rating: 10,
    });
    expect(response.status).toBe(201);
    expect((await response.json()).rating).toBe(10);
    expect(prisma.review.create).toHaveBeenCalledWith({
      data: { game_id: 1, user_id: 2, rating: 10, content: undefined },
      include: {
        user: { select: { id: true, username: true, avatar_url: true } },
        game: { select: { id: true, title: true, cover_url: true } },
      },
    });
  });
  it.each([0, 11, 1.5, "8", null])(
    "rejects invalid rating %j on create and update",
    async (rating) => {
      expect(
        (await request("/reviews", "POST", { game_id: 1, rating })).status,
      ).toBe(400);
      expect((await request("/reviews/3", "POST", { rating })).status).toBe(
        400,
      );
      expect(prisma.review.create).not.toHaveBeenCalled();
      expect(prisma.review.update).not.toHaveBeenCalled();
    },
  );
  it("accepts the lower boundary and rejects author spoofing or game reassignment", async () => {
    expect(
      (await request("/reviews", "POST", { game_id: 1, rating: 1 })).status,
    ).toBe(201);
    expect(
      (
        await request("/reviews", "POST", {
          game_id: 1,
          rating: 8,
          user_id: 99,
        })
      ).status,
    ).toBe(400);
    expect((await request("/reviews/3", "POST", { game_id: 5 })).status).toBe(
      400,
    );
    expect(
      (await request("/reviews/3", "POST", { content: "x".repeat(10001) }))
        .status,
    ).toBe(400);
  });
  it.each([null, "bad", "0", "-1", "2147483648"])(
    "requires a valid authenticated identity %j",
    async (identity) => {
      expect(
        (await request("/reviews", "POST", { game_id: 1, rating: 8 }, identity))
          .status,
      ).toBe(401);
      expect((await request("/reviews/3", "POST", {}, identity)).status).toBe(
        401,
      );
      expect(
        (await request("/reviews/3", "DELETE", undefined, identity)).status,
      ).toBe(401);
    },
  );
  it("requires the gateway secret even with an identity header", async () => {
    expect(
      (await fetch(`${baseUrl}/reviews/3`, { headers: { "user-id": "2" } }))
        .status,
    ).toBe(401);
  });
  it("enforces ownership and includes it in the atomic write predicate", async () => {
    expect(
      (await request("/reviews/3", "POST", { rating: 9 }, "99")).status,
    ).toBe(403);
    expect(
      (await request("/reviews/3", "DELETE", undefined, "99")).status,
    ).toBe(403);
    expect(prisma.review.update).not.toHaveBeenCalled();
    expect(prisma.review.delete).not.toHaveBeenCalled();
    expect(
      (await request("/reviews/3", "POST", { content: null })).status,
    ).toBe(201);
    expect(prisma.review.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 3, user_id: 2 },
        data: { content: null },
      }),
    );
    expect((await request("/reviews/3", "POST", { rating: 9 })).status).toBe(
      201,
    );
    expect(prisma.review.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: { rating: 9 } }),
    );
    expect((await request("/reviews/3", "DELETE")).status).toBe(200);
    expect(prisma.review.delete).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 3, user_id: 2 } }),
    );
  });
  it("maps duplicate reviews and write races to useful errors", async () => {
    const error = (code: string) =>
      new Prisma.PrismaClientKnownRequestError("failure", {
        code,
        clientVersion: "7.8.0",
      });
    prisma.review.create.mockRejectedValueOnce(error("P2002"));
    expect(
      (await request("/reviews", "POST", { game_id: 1, rating: 8 })).status,
    ).toBe(409);
    prisma.review.create.mockRejectedValueOnce(error("P2003"));
    expect(
      (await request("/reviews", "POST", { game_id: 1, rating: 8 })).status,
    ).toBe(404);
    prisma.review.update.mockRejectedValueOnce(error("P2025"));
    expect((await request("/reviews/3", "POST", { rating: 8 })).status).toBe(
      404,
    );
  });
  it("returns missing-resource errors", async () => {
    prisma.review.findUnique.mockResolvedValue(null);
    expect((await request("/reviews/3")).status).toBe(404);
    expect((await request("/reviews/3", "DELETE")).status).toBe(404);
    prisma.game.findUnique.mockResolvedValue(null);
    expect((await request("/games/1/reviews")).status).toBe(404);
    expect(
      (await request("/reviews", "POST", { game_id: 1, rating: 8 })).status,
    ).toBe(404);
    prisma.user.findUnique.mockResolvedValue(null);
    expect((await request("/users/2/reviews")).status).toBe(404);
  });
  it("paginates game and user reviews with stable ordering and matching totals", async () => {
    for (const [path, where] of [
      ["/games/1/reviews", { game_id: 1 }],
      ["/users/2/reviews", { user_id: 2 }],
    ] as const) {
      const response = await request(`${path}?page=2&limit=3`);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        total: 1,
        page: 2,
        limit: 3,
        data: [{ ...review, viewer_vote: null }],
      });
      expect(prisma.review.count).toHaveBeenLastCalledWith({ where });
      expect(prisma.review.findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where,
          skip: 3,
          take: 3,
          orderBy: [{ created_at: "desc" }, { id: "desc" }],
        }),
      );
    }
    expect((await request("/games/1/reviews?limit=101")).status).toBe(400);
    expect((await request("/reviews/invalid")).status).toBe(400);
    prisma.review.findMany.mockResolvedValue([]);
    prisma.review.count.mockResolvedValue(0);
    expect(await (await request("/games/1/reviews")).json()).toMatchObject({
      total: 0,
      data: [],
    });
  });
  it("reads denormalized rating stats and returns null for unrated games", async () => {
    prisma.game.findMany.mockResolvedValue([
      { ...game, review_count: 2, rating_sum: 15, average_rating: 7.5 },
      { id: 4, title: "Unrated", review_count: 0, rating_sum: 0, average_rating: 0 },
    ]);
    prisma.game.findUnique.mockResolvedValue({
      ...game,
      review_count: 2,
      rating_sum: 15,
      average_rating: 7.5,
    });
    const result = await (await request("/games")).json();
    expect(result.data[0]).toMatchObject({ review_count: 2, average_rating: 7.5 });
    expect(result.data[1]).toMatchObject({ review_count: 0, average_rating: null });
    expect(result.data[0]).not.toHaveProperty("rating_sum");
    expect(prisma.review.groupBy).not.toHaveBeenCalled();
    expect(await (await request("/games/1")).json()).toMatchObject({
      review_count: 2,
      average_rating: 7.5,
    });
  });
});
