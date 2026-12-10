import { INestApplication, ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";

describe("Covers, search, related games and stats", () => {
  let app: INestApplication;
  let baseUrl: string;
  const game = {
    id: 1,
    title: "Game",
    cover_url: "https://img.example/1.jpg",
    review_count: 2,
    rating_sum: 15,
    average_rating: 7.5,
  };
  const prisma = {
    game: {
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      aggregate: jest.fn(),
    },
    gameGenre: { findMany: jest.fn() },
    developer: { findUnique: jest.fn(), findMany: jest.fn(), count: jest.fn() },
    publisher: { findUnique: jest.fn(), findMany: jest.fn(), count: jest.fn() },
    genre: { findUnique: jest.fn() },
    review: { aggregate: jest.fn() },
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
    prisma.game.findMany.mockResolvedValue([game]);
    prisma.game.count.mockResolvedValue(1);
    prisma.game.findUnique.mockResolvedValue(game);
    prisma.game.create.mockResolvedValue(game);
    prisma.game.update.mockResolvedValue(game);
    prisma.developer.findUnique.mockResolvedValue({ id: 4, name: "Dev" });
    prisma.developer.findMany.mockResolvedValue([{ id: 4, name: "Dev" }]);
    prisma.developer.count.mockResolvedValue(1);
    prisma.publisher.findUnique.mockResolvedValue({ id: 5, name: "Pub" });
    prisma.publisher.findMany.mockResolvedValue([]);
    prisma.publisher.count.mockResolvedValue(0);
    prisma.genre.findUnique.mockResolvedValue({ id: 2, name: "RPG" });
    prisma.user.findUnique.mockResolvedValue({ id: 7, username: "u" });
  });

  const request = (
    path: string,
    method = "GET",
    body?: unknown,
    headers: Record<string, string> = {},
  ) =>
    fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        "content-type": "application/json",
        "x-secret-gr8": "test-secret",
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const admin = { "user-id": "1", role: "ADMIN" };

  describe("cover_url", () => {
    it("is accepted on create and can be cleared on update", async () => {
      expect(
        (
          await request(
            "/games",
            "POST",
            { title: "Game", cover_url: "https://img.example/1.jpg" },
            admin,
          )
        ).status,
      ).toBe(201);
      expect(prisma.game.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ cover_url: "https://img.example/1.jpg" }),
        }),
      );
      expect(
        (await request("/games/1", "POST", { cover_url: null }, admin)).status,
      ).toBe(201);
      expect(prisma.game.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ cover_url: null }),
        }),
      );
    });

    it.each(["not a url", "ftp://img.example/1.jpg", `https://x.io/${"a".repeat(500)}`])(
      "rejects %j",
      async (cover_url) => {
        expect(
          (await request("/games", "POST", { title: "Game", cover_url }, admin))
            .status,
        ).toBe(400);
        expect(prisma.game.create).not.toHaveBeenCalled();
      },
    );
  });

  describe("GET /search", () => {
    it("searches games by popularity and companies by name", async () => {
      const response = await request("/search?q=%20de%20&limit=3");
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body).toMatchObject({
        query: "de",
        games: { total: 1, data: [{ id: 1, average_rating: 7.5 }] },
        developers: { total: 1, data: [{ id: 4, name: "Dev" }] },
        publishers: { total: 0, data: [] },
      });
      const titleMatch = { title: { contains: "de", mode: "insensitive" } };
      expect(prisma.game.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: titleMatch,
          take: 3,
          orderBy: [{ review_count: "desc" }, { id: "desc" }],
        }),
      );
      expect(prisma.developer.findMany).toHaveBeenCalledWith({
        where: { name: { contains: "de", mode: "insensitive" } },
        take: 3,
        orderBy: [{ name: "asc" }, { id: "asc" }],
      });
    });

    it.each(["", "q=", "q=%20%20", `q=${"x".repeat(101)}`, "q=a&limit=21"])(
      "rejects %j",
      async (query) => {
        expect((await request(`/search?${query}`)).status).toBe(400);
      },
    );
  });

  describe("GET /games/:id/related", () => {
    it("uses the primary genre and excludes the game itself", async () => {
      prisma.gameGenre.findMany.mockResolvedValue([
        { genre_id: 2, is_primary: true },
        { genre_id: 3, is_primary: false },
      ]);
      const response = await request("/games/1/related?limit=4");
      expect(response.status).toBe(200);
      expect(prisma.game.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: { not: 1 }, genres: { some: { genre_id: { in: [2] } } } },
          take: 4,
          orderBy: [
            { average_rating: "desc" },
            { review_count: "desc" },
            { id: "desc" },
          ],
        }),
      );
    });

    it("falls back to every genre, and is empty without genres", async () => {
      prisma.gameGenre.findMany.mockResolvedValue([
        { genre_id: 2, is_primary: false },
        { genre_id: 3, is_primary: false },
      ]);
      await request("/games/1/related");
      expect(prisma.game.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            genres: { some: { genre_id: { in: [2, 3] } } },
          }),
          take: 6,
        }),
      );
      prisma.game.findMany.mockClear();
      prisma.gameGenre.findMany.mockResolvedValue([]);
      expect(await (await request("/games/1/related")).json()).toEqual([]);
      expect(prisma.game.findMany).not.toHaveBeenCalled();
    });

    it("404s for a missing game and validates the limit", async () => {
      expect((await request("/games/1/related?limit=21")).status).toBe(400);
      prisma.game.findUnique.mockResolvedValue(null);
      expect((await request("/games/9/related")).status).toBe(404);
    });
  });

  describe("stats", () => {
    it.each([
      ["/developers/4/stats", { AND: [{ developer_id: 4 }] }],
      ["/publishers/5/stats", { AND: [{ publisher_id: 5 }] }],
      ["/genres/2/stats", { AND: [{ genres: { some: { genre_id: 2 } } }] }],
    ])("aggregates %s", async (path, where) => {
      prisma.game.aggregate.mockResolvedValue({
        _count: { _all: 3 },
        _sum: { review_count: 4, rating_sum: 30 },
      });
      const response = await request(path);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        game_count: 3,
        review_count: 4,
        average_rating: 7.5,
      });
      expect(prisma.game.aggregate).toHaveBeenCalledWith(
        expect.objectContaining({ where }),
      );
    });

    it("returns a null average without reviews and 404 for missing companies", async () => {
      prisma.game.aggregate.mockResolvedValue({
        _count: { _all: 0 },
        _sum: { review_count: null, rating_sum: null },
      });
      expect(await (await request("/developers/4/stats")).json()).toEqual({
        game_count: 0,
        review_count: 0,
        average_rating: null,
      });
      prisma.developer.findUnique.mockResolvedValue(null);
      expect((await request("/developers/9/stats")).status).toBe(404);
    });

    it("summarizes a user's reviews", async () => {
      prisma.review.aggregate.mockResolvedValue({
        _count: { _all: 2 },
        _avg: { rating: 8.5 },
        _sum: { vote_score: 3 },
      });
      expect(await (await request("/users/7/stats")).json()).toEqual({
        review_count: 2,
        average_rating: 8.5,
        vote_score: 3,
      });
      expect(prisma.review.aggregate).toHaveBeenCalledWith(
        expect.objectContaining({ where: { user_id: 7 } }),
      );
      prisma.user.findUnique.mockResolvedValue(null);
      expect((await request("/users/9/stats")).status).toBe(404);
    });
  });
});
