import { INestApplication, ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
import { CacheService } from "../src/cache/cache.service";
import { PrismaService } from "../src/prisma/prisma.service";

describe("Listing, feeds and votes", () => {
  let app: INestApplication;
  let baseUrl: string;
  const game = {
    id: 1,
    title: "Game",
    review_count: 2,
    rating_sum: 15,
    average_rating: 7.5,
  };
  const review = {
    id: 3,
    game_id: 1,
    user_id: 2,
    rating: 8,
    content: "Great",
    vote_score: 1,
    user: { id: 2, username: "author", avatar_url: null },
    game: { id: 1, title: "Game" },
  };
  const prisma = {
    game: { findMany: jest.fn(), count: jest.fn(), findUnique: jest.fn() },
    review: {
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
      groupBy: jest.fn(),
    },
    userReviewPoint: { upsert: jest.fn(), deleteMany: jest.fn() },
    developer: { findUnique: jest.fn() },
    user: { findUnique: jest.fn(), findFirst: jest.fn(), create: jest.fn() },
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
    prisma.game.findMany.mockResolvedValue([game]);
    prisma.game.count.mockResolvedValue(1);
    prisma.game.findUnique.mockResolvedValue(game);
    prisma.review.findMany.mockResolvedValue([review]);
    prisma.review.count.mockResolvedValue(1);
    prisma.review.findUnique.mockResolvedValue(review);
    prisma.review.groupBy.mockResolvedValue([]);
    prisma.developer.findUnique.mockResolvedValue({ id: 4, name: "Dev" });
  });

  const request = (
    path: string,
    method = "GET",
    body?: unknown,
    identity: string | null = null,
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

  describe("GET /games", () => {
    it("applies every filter and the requested sort", async () => {
      const response = await request(
        "/games?q=%20Zel%20&genre_id=2&platform_id=3&developer_id=4&publisher_id=5" +
          "&released_from=2020-01-01&released_to=2020-12-31&min_reviews=3" +
          "&sort=average_rating&order=desc&page=2&limit=5",
      );
      expect(response.status).toBe(200);
      const where = {
        AND: [
          { title: { contains: "Zel", mode: "insensitive" } },
          { genres: { some: { genre_id: 2 } } },
          { platforms: { some: { platform_id: 3 } } },
          { developer_id: 4 },
          { publisher_id: 5 },
          {
            release_date: {
              gte: new Date("2020-01-01"),
              lte: new Date("2020-12-31"),
            },
          },
          { review_count: { gte: 3 } },
        ],
      };
      expect(prisma.game.count).toHaveBeenCalledWith({ where });
      expect(prisma.game.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where,
          skip: 5,
          take: 5,
          orderBy: [
            { average_rating: "desc" },
            { review_count: "desc" },
            { id: "desc" },
          ],
        }),
      );
      expect(await response.json()).toMatchObject({
        total: 1,
        page: 2,
        limit: 5,
        data: [{ id: 1, average_rating: 7.5 }],
      });
    });

    it.each([
      ["", [{ release_date: { sort: "desc", nulls: "last" } }, { id: "desc" }]],
      ["?sort=title", [{ title: "asc" }, { id: "asc" }]],
      ["?sort=review_count&order=asc", [{ review_count: "asc" }, { id: "asc" }]],
      ["?sort=created_at", [{ created_at: "desc" }, { id: "desc" }]],
    ])("sorts %j", async (query, orderBy) => {
      expect((await request(`/games${query}`)).status).toBe(200);
      expect(prisma.game.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: {}, orderBy }),
      );
    });

    it.each([
      "sort=rating",
      "order=up",
      "released_from=2020-13-01",
      "released_to=yesterday",
      "genre_id=0",
      "min_reviews=-1",
      `q=${"x".repeat(101)}`,
      "unknown=1",
    ])("rejects %s", async (query) => {
      expect((await request(`/games?${query}`)).status).toBe(400);
      expect(prisma.game.findMany).not.toHaveBeenCalled();
    });
  });

  describe("GET /games/:id/rating-distribution", () => {
    it("returns all ten buckets, filling gaps with zero", async () => {
      prisma.review.groupBy.mockResolvedValue([
        { rating: 8, _count: { _all: 3 } },
        { rating: 10, _count: { _all: 1 } },
      ]);
      const response = await request("/games/1/rating-distribution");
      expect(response.status).toBe(200);
      const buckets = await response.json();
      expect(buckets).toHaveLength(10);
      expect(buckets[0]).toEqual({ rating: 1, count: 0 });
      expect(buckets[7]).toEqual({ rating: 8, count: 3 });
      expect(buckets[9]).toEqual({ rating: 10, count: 1 });
      expect(prisma.review.groupBy).toHaveBeenCalledWith(
        expect.objectContaining({ by: ["rating"], where: { game_id: 1 } }),
      );
    });

    it("returns 404 for a missing game", async () => {
      prisma.game.findUnique.mockResolvedValue(null);
      expect((await request("/games/9/rating-distribution")).status).toBe(404);
      expect(prisma.review.groupBy).not.toHaveBeenCalled();
    });
  });

  describe("GET /developers/:id/games", () => {
    it("lists the developer's games with the shared filters", async () => {
      const response = await request("/developers/4/games?sort=title&q=a");
      expect(response.status).toBe(200);
      expect(prisma.game.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            AND: [
              { title: { contains: "a", mode: "insensitive" } },
              { developer_id: 4 },
            ],
          },
          orderBy: [{ title: "asc" }, { id: "asc" }],
        }),
      );
    });

    it("cannot be redirected to another developer through the query", async () => {
      await request("/developers/4/games?developer_id=7");
      expect(prisma.game.count).toHaveBeenCalledWith({
        where: { AND: [{ developer_id: 4 }] },
      });
    });

    it("returns 404 for a missing developer", async () => {
      prisma.developer.findUnique.mockResolvedValue(null);
      expect((await request("/developers/9/games")).status).toBe(404);
      expect(prisma.game.findMany).not.toHaveBeenCalled();
    });
  });

  describe("reviews", () => {
    it("serves a filtered feed with the viewer's vote", async () => {
      prisma.review.findMany.mockResolvedValue([
        { ...review, votes: [{ vote_type: "LIKE" }] },
      ]);
      const response = await request(
        "/reviews?game_id=1&user_id=2&sort=vote_score",
        "GET",
        undefined,
        "5",
      );
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.data[0]).toMatchObject({
        game: { id: 1, title: "Game" },
        viewer_vote: "LIKE",
      });
      expect(body.data[0]).not.toHaveProperty("votes");
      expect(prisma.review.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { game_id: 1, user_id: 2 },
          orderBy: [
            { vote_score: "desc" },
            { created_at: "desc" },
            { id: "desc" },
          ],
          include: expect.objectContaining({
            votes: {
              where: { user_id: 5 },
              select: { vote_type: true },
              take: 1,
            },
          }),
        }),
      );
    });

    it("omits viewer data for anonymous readers", async () => {
      const body = await (await request("/reviews")).json();
      expect(body.data[0].viewer_vote).toBeNull();
      expect(prisma.review.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {},
          orderBy: [{ created_at: "desc" }, { id: "desc" }],
          include: expect.not.objectContaining({ votes: expect.anything() }),
        }),
      );
    });

    it("sorts game reviews by rating", async () => {
      await request("/games/1/reviews?sort=rating&order=asc");
      expect(prisma.review.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: [{ rating: "asc" }, { created_at: "desc" }, { id: "desc" }],
        }),
      );
      expect((await request("/games/1/reviews?sort=helpful")).status).toBe(400);
    });
  });

  describe("review votes", () => {
    it("upserts the viewer's vote and returns the refreshed review", async () => {
      prisma.review.findUnique
        .mockResolvedValueOnce(review)
        .mockResolvedValueOnce({
          ...review,
          vote_score: 2,
          votes: [{ vote_type: "LIKE" }],
        });
      const response = await request(
        "/reviews/3/vote",
        "POST",
        { vote_type: "LIKE" },
        "5",
      );
      expect(response.status).toBe(201);
      expect(await response.json()).toMatchObject({
        vote_score: 2,
        viewer_vote: "LIKE",
      });
      expect(prisma.userReviewPoint.upsert).toHaveBeenCalledWith({
        where: { review_id_user_id: { review_id: 3, user_id: 5 } },
        create: { review_id: 3, user_id: 5, vote_type: "LIKE" },
        update: { vote_type: "LIKE" },
      });
    });

    it("rejects self-votes, bad types and anonymous voters", async () => {
      expect(
        (await request("/reviews/3/vote", "POST", { vote_type: "LIKE" }, "2"))
          .status,
      ).toBe(403);
      expect(
        (await request("/reviews/3/vote", "POST", { vote_type: "UP" }, "5"))
          .status,
      ).toBe(400);
      expect(
        (await request("/reviews/3/vote", "POST", { vote_type: "LIKE" }))
          .status,
      ).toBe(401);
      expect(prisma.userReviewPoint.upsert).not.toHaveBeenCalled();
    });

    it("clears a vote idempotently and 404s for missing reviews", async () => {
      expect(
        (await request("/reviews/3/vote", "DELETE", undefined, "5")).status,
      ).toBe(200);
      expect(prisma.userReviewPoint.deleteMany).toHaveBeenCalledWith({
        where: { review_id: 3, user_id: 5 },
      });
      prisma.review.findUnique.mockResolvedValue(null);
      expect(
        (await request("/reviews/9/vote", "DELETE", undefined, "5")).status,
      ).toBe(404);
    });
  });

  describe("usernames", () => {
    it.each(["ab", "has space", "dash-name", "x".repeat(51)])(
      "rejects %j at registration",
      async (username) => {
        const response = await request("/users", "POST", {
          username,
          email: "new@example.com",
          password: "password123",
        });
        expect(response.status).toBe(400);
        expect(prisma.user.create).not.toHaveBeenCalled();
      },
    );
  });
});

describe("CacheService without Redis", () => {
  const cache = new CacheService({ get: () => undefined } as never);

  it("calls the loader every time", async () => {
    const loader = jest.fn().mockResolvedValue({ value: 1 });
    await cache.wrap("games", "k", loader);
    await cache.wrap("games", "k", loader);
    expect(loader).toHaveBeenCalledTimes(2);
    await expect(cache.invalidate("games")).resolves.toBeUndefined();
  });

  it("builds keys independent of property order and skips empty values", () => {
    expect(CacheService.keyFor("list", { b: 2, a: "x y", c: undefined, d: "" })).toBe(
      CacheService.keyFor("list", { a: "x y", b: 2 }),
    );
    expect(CacheService.keyFor("list", { a: "x y", b: 2 })).toBe("list?a=x%20y&b=2");
  });
});
